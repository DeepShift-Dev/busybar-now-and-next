// The hint cards' faces: every card shows a picture of the button it is about in the corner, names its control in
// button blue, and its two lines fit the 56 px beside the picture, measured with the BUSY Bar's own font widths
// (busy-lib's font map, read here directly rather than through src/widths.ts).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Element } from "../src/bar.ts";
import { BUTTON_BLUE, buttonLine, buttonPicture } from "../src/buttons.ts";
import { front, TIP_ROOM } from "../src/front.ts";
import { CARDS } from "../src/hints.ts";

/** Advance of each printable letter in a font, from busy-lib's font map. */
function widths(font: string): Map<string, number> {
  const path = new URL(`../node_modules/@busy-app/busy-lib/dist/Utils/font/maps/${font}.json`, import.meta.url);
  const raw = JSON.parse(readFileSync(path, "utf8")).fonts[font] as { runs: number[]; firstCode: number; fallback: number[] };
  const table = new Map<string, number>();
  let prev = raw.firstCode;
  const ranges: [number, number, number][] = [];
  for (let i = 0; i < raw.runs.length; i += 5) {
    const first = prev + raw.runs[i];
    const last = first + raw.runs[i + 1];
    ranges.push([first, last, raw.runs[i + 2]]);
    prev = last;
  }
  for (let code = 32; code < 127; code += 1) {
    const hit = ranges.find(([a, b]) => a <= code && code <= b);
    table.set(String.fromCharCode(code), hit ? hit[2] : raw.fallback[0]);
  }
  return table;
}

const SMALL = widths("small");
const width = (text: string): number => (text === "" ? 0 : [...text].reduce((sum, letter) => sum + (SMALL.get(letter) ?? 0), 0) - 1);

test("every hint card fits beside its button picture", () => {
  assert.equal(TIP_ROOM, 56);
  // The OK card's second line is either plan (src/views.ts cardBottom).
  for (const [, control, effect] of [...CARDS, ["ok", "Press OK", "weekday plan"] as const]) {
    assert.ok(width(control) <= 56 && width(effect) <= 56, `"${control}" ${width(control)} / "${effect}" ${width(effect)}`);
  }
});

/** The text parts of a frame on one line (ids `id`, `id_1`...), left to right. */
const partsOf = (frame: Element[], id: string) =>
  frame
    .filter((element) => element.type === "text" && (element.id === id || element.id.startsWith(`${id}_`)))
    .map((element) => element as Element & { type: "text"; text: string; color: string; x: number; y: number; align: string })
    .sort((a, b) => a.x - b.x);

const CONTROL_NAME = /^(Hold Start|Hold OK|Start\/Pause|Start|OK|Back|Turn)$/;

/**
 * Checks a line drawn by buttonLine: control names in blue, the rest in `color`, the parts end to end from `x` (a space
 * between two parts is the font's 2 px), on one y and alignment, never cut or scrolled, and the line within `room`.
 */
function checkLine(frame: Element[], id: string, value: string, color: string, x: number, y: number, room: number): void {
  const parts = partsOf(frame, id);
  assert.equal(parts.map((part) => part.text).join("").replace(/ /g, ""), value.replace(/ /g, ""), `"${value}"`);
  let at = x;
  let rest = value;
  for (const part of parts) {
    const skipped = rest.indexOf(part.text);
    at += skipped < 0 ? 0 : width(rest.slice(0, skipped)) + (skipped > 0 ? 1 : 0);
    assert.equal(part.x, at, `"${part.text}" in "${value}" starts where the text before it ends`);
    assert.equal(part.color, CONTROL_NAME.test(part.text) ? BUTTON_BLUE : color, `"${part.text}" in "${value}"`);
    assert.equal(part.y, y);
    assert.equal(part.font, "small");
    assert.equal((part as { width?: number }).width, undefined, "no part is cut or scrolled");
    at += width(part.text) + 1;
    rest = rest.slice(skipped + part.text.length);
  }
  assert.ok(width(value) <= room, `"${value}" is ${width(value)} px`);
}

test("each card shows its button's picture in the corner, and its words from x 15, the control's name in blue", () => {
  for (const [button, top, bottom] of CARDS) {
    const elements = front({ kind: "tip", button, top, bottom });
    const picture = elements.find((e) => e.type === "xpmbitmap") as (Element & { type: "xpmbitmap" }) | undefined;
    assert.deepEqual(picture, buttonPicture(button), button);
    checkLine(elements, "word", top, "#FFFFFFFF", 15, -1, 56);
    checkLine(elements, "label", bottom, "#FFFFFFB0", 15, 17, 56);
    assert.ok(partsOf(elements, "word").every((part) => part.align === "top_left"));
    assert.ok(partsOf(elements, "label").every((part) => part.align === "bottom_left"));
    // Every card names its control on its first line, in blue.
    assert.ok(partsOf(elements, "word").some((part) => part.color === BUTTON_BLUE), `"${top}" names its control`);
  }
});

test("a control's name is coloured only where it names the control", () => {
  const colors = (value: string) => buttonLine("h", value, "#FFFFFFFF", 0, 0, "top_left").map((e) => [e.type === "text" ? e.text : "", e.type === "text" ? e.color : ""]);
  assert.deepEqual(colors("Hold OK to change"), [["Hold OK", BUTTON_BLUE], ["to change", "#FFFFFFFF"]]);
  assert.deepEqual(colors("Start: keep  Back: no"), [["Start", BUTTON_BLUE], [": keep", "#FFFFFFFF"], ["Back", BUTTON_BLUE], [": no", "#FFFFFFFF"]]);
  assert.deepEqual(colors("Started"), [["Started", "#FFFFFFFF"]]);
  assert.deepEqual(colors("Turn the wheel"), [["Turn", BUTTON_BLUE], ["the wheel", "#FFFFFFFF"]]);
});

test("the cards picture the wheel turned, Start/Pause, OK pressed and held, and Back, in the shared colours", () => {
  assert.deepEqual(CARDS.map((card) => card[0]), ["turn", "start", "ok", "hold", "back"]);
  const colors = (button: Parameters<typeof buttonPicture>[0]): string[] => {
    const e = buttonPicture(button);
    return e.type === "xpmbitmap" ? (e.data.match(/#[0-9A-F]{6}/g) ?? []) : [];
  };
  assert.deepEqual(colors("turn"), ["#FFFFFF", "#B0B0B0"]);
  assert.deepEqual(colors("start"), ["#B0B0B0"]);
  assert.deepEqual(colors("holdStart"), ["#FFB020"]);
  assert.deepEqual(colors("ok"), ["#B0B0B0", "#FFFFFF"]);
  assert.deepEqual(colors("hold"), ["#B0B0B0", "#FFB020"]);
  assert.deepEqual(colors("back"), ["#B0B0B0", "#FFFFFF"]);
});
