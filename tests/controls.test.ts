// The rules of the controls: src/controls.ts, on the sample plans of src/samples.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { look, picker, switchPlan, turnPicture, whatsNext } from "../src/controls.ts";
import { PICTURES } from "../src/pictures.ts";
import { boardAt, localDay, type Board } from "../src/plan.ts";
import { choosePlans, SAMPLE_WEEKDAY, SAMPLE_WEEKEND } from "../src/samples.ts";
import type { Mode } from "../src/views.ts";
import { rows } from "./rows.ts";

const PT = 480;
const MINUTE = 60000;
/** Monday 30 November 2026, 16:20 in the bar's zone: Homework now on the sample weekday, Play next. */
const MONDAY = Date.parse("2026-11-30T16:20:00Z") + PT * MINUTE;
const sample = choosePlans(SAMPLE_WEEKDAY, SAMPLE_WEEKEND, [0, 6]);
const board = boardAt(MONDAY, PT, sample, null) as Board;
const BOARD: Mode = { kind: "board" };

test("the wheel: a look at the block before or after, back to the board at the block now, a nudge past the ends", () => {
  const later = look(board, BOARD, 1);
  assert.deepEqual(later, { kind: "peek", start: board.entries[board.nowIndex + 1].start });
  const peek: Mode = { kind: "peek", start: board.entries[board.nowIndex + 1].start };
  assert.deepEqual(look(board, peek, -1), { kind: "board" });
  assert.deepEqual(look(board, peek, 1), { kind: "peek", start: board.entries[board.nowIndex + 2].start });
  const last: Mode = { kind: "peek", start: board.entries[board.entries.length - 1].start };
  assert.deepEqual(look(board, last, 1), { kind: "edge", side: 1 });
  const first: Mode = { kind: "peek", start: board.entries[0].start };
  assert.deepEqual(look(board, first, -1), { kind: "edge", side: -1 });
  // A look at a block the day no longer has counts from the block now.
  assert.deepEqual(look(board, { kind: "peek", start: 1 }, 1), later);
});

test("Start/Pause: up to what's next, back from it, and from a look to the board", () => {
  assert.equal(whatsNext(BOARD), "up");
  assert.equal(whatsNext({ kind: "next" }), "back");
  assert.equal(whatsNext({ kind: "peek", start: 0 }), "board");
  assert.equal(whatsNext({ kind: "note", note: { sign: "note", top: "a", bottom: "b" } }), "up");
});

test("OK: the other plan for today, and OK again puts the usual one back", () => {
  const day = localDay(MONDAY, PT);
  const first = switchPlan(day, sample, null);
  assert.deepEqual(first, { kind: "switch", plan: "weekend", override: { day, plan: "weekend" } });
  assert.deepEqual(switchPlan(day, sample, { day, plan: "weekend" }), { kind: "switch", plan: "weekday", override: null });
  // On a Saturday the usual plan is the weekend one, so OK chooses the weekday plan for the day.
  const saturday = localDay(MONDAY - 2 * 24 * 60 * MINUTE, PT);
  assert.deepEqual(switchPlan(saturday, sample, null), { kind: "switch", plan: "weekday", override: { day: saturday, plan: "weekday" } });
  // One plan serves every day: nothing to switch to.
  assert.deepEqual(switchPlan(day, choosePlans(rows("07:00 Wake up, 08:00 School"), rows(""), [0, 6]), null), { kind: "one plan" });
  // Never into a plan with nothing readable, and a day that cannot be read can still switch to a good one.
  assert.deepEqual(switchPlan(day, choosePlans(rows("07:00 Wake up"), rows("Lie in, Pancakes"), [0, 6]), null), { kind: "unreadable", plan: "weekend" });
  const brokenWeekday = choosePlans(rows("Lie in"), rows("08:00 Park"), [0, 6]);
  assert.equal(switchPlan(day, brokenWeekday, null).kind, "switch");
});

test("Hold OK: the picker on the block in the big place, and back to where it came from", () => {
  const now = board.entries[board.nowIndex];
  assert.deepEqual(picker(board, BOARD), { kind: "pick", start: now.start, name: "Homework", picture: "homework", matched: "homework", then: BOARD });
  const next = board.entries[board.nowIndex + 1];
  const onNext = picker(board, { kind: "next" });
  assert.ok(onNext.kind === "pick" && onNext.name === next.block.name && onNext.then.kind === "board");
  const peek: Mode = { kind: "peek", start: board.entries[board.nowIndex + 2].start };
  const onPeek = picker(board, peek);
  assert.ok(onPeek.kind === "pick" && onPeek.start === peek.start && onPeek.then === peek);
});

test("the wheel in the picker goes round every picture", () => {
  assert.equal(turnPicture("homework", 1), PICTURES[PICTURES.indexOf("homework") + 1]);
  assert.equal(turnPicture(PICTURES[PICTURES.length - 1], 1), PICTURES[0]);
  assert.equal(turnPicture(PICTURES[0], -1), PICTURES[PICTURES.length - 1]);
  let picture = turnPicture("rest", 0);
  for (let i = 0; i < PICTURES.length; i += 1) picture = turnPicture(picture, 1);
  assert.equal(picture, "rest");
});
