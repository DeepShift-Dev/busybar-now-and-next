// The screen against a stand-in bar: src/screen.ts. Firmware 1.5.1 refuses draws and clears (409) while a BUSY or
// custom timer runs; the newest frame must get through once it stops refusing, with nothing reported.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Displays, Element } from "../src/bar.ts";
import { createScreen, OFF_X } from "../src/screen.ts";

const text = (id: string, value: string): Element => ({ id, type: "text", text: value, font: "small", x: 0, y: 0 });
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

function standIn() {
  const shown = new Map<string, Element>();
  let refusing = false;
  let failWith: Error | null = null;
  let failOnce = false;
  const calls: string[] = [];
  /** Every draw request's elements, in order. */
  const draws: Element[][] = [];
  const refusal = (): Error => Object.assign(new Error("Not drawn due to low priority"), { status: 409 });
  const displays: Displays = {
    async draw(elements) {
      calls.push(`draw ${elements.map((e) => e.id).join(",")}`);
      draws.push([...elements]);
      if (failWith !== null) {
        const err = failWith;
        if (failOnce) failWith = null;
        throw err;
      }
      if (refusing) throw refusal();
      for (const e of elements) shown.set(e.id, e);
    },
    async clear(ids) {
      calls.push(ids === undefined ? "clear all" : `clear ${ids.join(",")}`);
      if (refusing) throw refusal();
      if (ids === undefined) shown.clear();
      else for (const id of ids) shown.delete(id);
    },
  };
  return {
    displays,
    shown,
    calls,
    draws,
    refuse(on: boolean) {
      refusing = on;
    },
    fail(err: Error | null, once = false) {
      failWith = err;
      failOnce = once;
    },
  };
}

test("sends only what changed; what is gone leaves in the same request, moved off, and is cleared after", async () => {
  const bar = standIn();
  const screen = createScreen(bar.displays, () => assert.fail("nothing to report"), 20);
  screen.show([text("a", "1"), text("b", "2")]);
  await wait(5);
  screen.show([text("a", "1"), text("c", "3")]);
  await wait(5);
  // One request swaps the screen: b off the display and c on it together, so old and new never show at once. No clear
  // comes before it, so the display is never left empty.
  assert.deepEqual(bar.calls, ["draw a,b", "draw b,c", "clear b"]);
  const [away, arrive] = bar.draws[1];
  assert.deepEqual(away, { ...text("b", "2"), x: OFF_X }, "b goes as it was last drawn, only moved off");
  assert.deepEqual(arrive, text("c", "3"));
  assert.deepEqual([...bar.shown.keys()].sort(), ["a", "c"]);
  screen.close();
});

test("the end of a move: the animation leaves in the request that draws the board, so it never flashes empty", async () => {
  const bar = standIn();
  const screen = createScreen(bar.displays, () => assert.fail("nothing to report"), 20);
  const move: Element = { id: "move", type: "animation", path: "animations/x.anim", x: 0, y: 1 };
  screen.show([move]);
  await wait(5);
  screen.show([text("word", "Dinner")]);
  await wait(5);
  assert.deepEqual(bar.calls, ["draw move", "draw move,word", "clear move"]);
  assert.equal(bar.draws[1][0].x, OFF_X);
  assert.equal(bar.draws[1][0].type, "animation", "an element keeps its type when it moves off");
  screen.close();
});

test("a frame too big for one request: everything gone leaves in the first one", async () => {
  const bar = standIn();
  const screen = createScreen(bar.displays, () => assert.fail("nothing to report"), 20);
  const many = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => text(`${prefix}${i}`, prefix));
  screen.show(many("old", 6));
  await wait(5);
  screen.show(many("new", 18));
  await wait(5);
  assert.equal(bar.draws.length, 3);
  assert.equal(bar.draws[1].length, 20);
  assert.ok(bar.draws[1].slice(0, 6).every((e) => e.id.startsWith("old") && e.x === OFF_X));
  assert.equal(bar.draws[2].length, 4);
  assert.equal(bar.calls.at(-1), "clear old0,old1,old2,old3,old4,old5");
  assert.deepEqual([...bar.shown.keys()].sort(), many("new", 18).map((e) => e.id).sort());
  screen.close();
});

test("a refused frame (409) is kept and sent again, whole, once the bar takes it, and is not reported", async () => {
  const bar = standIn();
  const reported: unknown[] = [];
  const screen = createScreen(bar.displays, (err) => reported.push(err), 20);
  screen.show([text("a", "1")]);
  await wait(5);
  bar.refuse(true);
  screen.show([text("a", "2"), text("b", "x")]);
  await wait(5);
  // While refused, newer frames wait; only the newest goes when the bar takes frames again.
  screen.show([text("a", "3")]);
  await wait(30);
  bar.refuse(false);
  await wait(40);
  assert.deepEqual(reported, []);
  assert.deepEqual([...bar.shown.entries()].map(([id, e]) => [id, e.type === "text" ? e.text : ""]), [["a", "3"]]);
  assert.ok(bar.calls.includes("clear all"), "the displays are cleared before the frame goes whole");
  screen.close();
});

test("another failure is reported once, however often it repeats", async () => {
  const bar = standIn();
  const reported: unknown[] = [];
  const screen = createScreen(bar.displays, (err) => reported.push(err), 10);
  bar.fail(new Error("socket error"));
  screen.show([text("a", "1")]);
  await wait(45);
  assert.equal(reported.length, 1);
  bar.fail(null);
  await wait(20);
  assert.equal(bar.shown.get("a")?.type, "text");
  screen.close();
});

test("a request overtaken by a reset (Back on firmware 1.3.1) is sent again at once, without a word", async () => {
  const bar = standIn();
  const reported: unknown[] = [];
  const screen = createScreen(bar.displays, (err) => reported.push(err), 1000);
  bar.fail(new Error("element_ids is non-existent"), true);
  screen.show([text("a", "1")]);
  screen.reset();
  await wait(10);
  assert.deepEqual(reported, []);
  assert.ok(bar.shown.has("a"));
  screen.close();
});

test("after a short Back (reset) the whole next frame is drawn again, the old moved off, with no clear first", async () => {
  const bar = standIn();
  const screen = createScreen(bar.displays, () => assert.fail("nothing to report"), 20);
  screen.show([text("a", "1"), text("b", "2")]);
  await wait(5);
  screen.reset();
  screen.show([text("a", "1"), text("c", "3")]);
  await wait(5);
  // a has not changed but goes again (firmware 1.3.1 takes the app's elements away on Back); b leaves in the same
  // request, moved off; nothing is cleared before the draw, so the display is never empty.
  assert.deepEqual(bar.calls, ["draw a,b", "draw b,a,c", "clear b"]);
  assert.equal(bar.draws[1][0].x, OFF_X);
  // The frame after it sends only what changed again.
  screen.show([text("a", "1"), text("c", "4")]);
  await wait(5);
  assert.deepEqual(bar.calls.at(-1), "draw c");
  screen.close();
});
