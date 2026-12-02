// The back display, for whoever sits behind the bar: the whole day. A bar across the top shows the day's blocks in
// proportion with a line at the time now; under it, the list of blocks with their times, the one now lit. At the foot,
// two help lines name every control; over them, when there is one, a line says what to fix (a row could not be read),
// where to set the day (the sample days) or which picture is being chosen, and the list then has two rows. Every text
// is in the small font or larger: the tiny font reads poorly on the back display. Pure.
//
//   WEEKDAY PLAN                       4:12 pm
//   [====|==|=====I==|====|==]
//      3:30 pm  Snack
//      4:00 pm  Homework                 (lit)
//      5:00 pm  Play
//   START: NEXT   OK: PLAN   TURN: LOOK
//   BACK: LEAVE
import type { Element } from "./bar.ts";
import type { Board, Entry } from "./plan.ts";
import { clockLong } from "./words.ts";

/** The back display is grey: these are its shades. Its right 12 px belong to the bar's status column. */
const BRIGHT = "#FFFFFFFF";
const LIGHT = "#C8C8C8FF";
const DIM = "#787878FF";
const BLACK = "#000000FF";
export const BACK_WIDTH = 148;

/** The day bar's place and size; the list's rows: three, or two over a message. */
const BAR_X = 2;
const BAR_Y = 12;
const BAR_W = 144;
const BAR_H = 7;
const ROWS = 3;
const ROW_Y = 20;
const ROW_PITCH = 12;
const TIME_RIGHT = 47;
const NAME_X = 53;
const NAME_ROOM = BACK_WIDTH - NAME_X - 2;
/** The message line, by its top: small capitals on rows 60 to 64, clear of the third row (it ends at row 55). */
const MESSAGE_Y = 52;
/**
 * The two help lines, by their top, in the small font: capitals on rows 63 to 67 and 72 to 76, clear of the third row
 * (it ends at row 55) and of the message line (rows 54 to 58), with the display's last rows left clear.
 */
export const HELP_Y = [61, 70] as const;
/** The room a line of text has on the back display: its width less a 2 px margin each side. */
export const LINE_ROOM = BACK_WIDTH - 4;
/** How long the last block is drawn on the day bar: it runs through the night. */
const LAST_BLOCK_MS = 60 * 60 * 1000;

export interface Back {
  /** The plan's name, in capitals: "WEEKDAY PLAN". Short enough to leave the clock its room. */
  readonly title: string;
  /** The time now: "4:12 pm". */
  readonly clock: string;
  readonly board: Board | null;
  /** The entry the front display is about: the one now, or the one the wheel is on. */
  readonly focus: number;
  readonly hour24: boolean;
  /** The line over the help: what to fix, where to set the day, or the picture being chosen; null for none. */
  readonly message: string | null;
  /** The two help lines at the foot, `CONTROL: ACTION` pairs in capitals; an empty line is left out. */
  readonly help: readonly [string, string];
  /** Where the day is set, as the last line of the how-to shown when today's plan has nothing that could be read. */
  readonly where: string;
  /** True until the settings have arrived: only the title shows, and dashes for the time. */
  readonly loading: boolean;
}

function label(id: string, value: string, y: number, color: string): Element {
  return { id, type: "text", text: value, font: "small", color, x: 2, y, align: "top_left", display: "back", z_index: 2 };
}

/** The last day bar made, and what it was made from: the same day, focus and minute give the very same element. */
let lastBar: { entries: readonly Entry[]; focus: number; mark: number; element: Element | null } | null = null;

/**
 * The day bar as one picture: a block for each of the day's blocks, as long as it lasts (at least a pixel), the past
 * ones dim, the one looked at bright; and a line at the time now. One picture, not a rectangle per block: each element
 * costs memory, and the same picture is sent once (src/screen.ts skips the very same element).
 */
export function dayBar(entries: readonly Entry[], focus: number, nowIndex: number, time: number): Element | null {
  const today = entries.map((entry, i) => ({ entry, i })).filter(({ entry }) => entry.day === "today");
  if (today.length === 0) return null;
  const start = today[0].entry.start;
  const end = today[today.length - 1].entry.start + LAST_BLOCK_MS;
  const xOf = (moment: number): number => Math.max(0, Math.min(BAR_W - 1, Math.round(((moment - start) / (end - start)) * BAR_W)));
  const mark = xOf(time);
  if (lastBar !== null && lastBar.entries === entries && lastBar.focus === focus && lastBar.mark === mark) return lastBar.element;
  const row: string[] = [];
  for (let x = 0; x < BAR_W; x += 1) row.push(".");
  today.forEach(({ entry, i }, k) => {
    const from = xOf(entry.start);
    // A 1 px gap before the next block, but never less than a pixel of its own.
    const to = k + 1 < today.length ? Math.max(from, xOf(today[k + 1].entry.start) - 2) : BAR_W - 1;
    const shade = i === focus ? "b" : i < nowIndex ? "a" : "c";
    for (let x = from; x <= to; x += 1) row[x] = shade;
  });
  const middle = row.join("");
  const edge = middle.split("").map((_shade, x) => (x === mark ? "b" : ".")).join("");
  const body = middle.slice(0, mark) + "b" + middle.slice(mark + 1);
  const rows = [edge, body, body, body, body, body, edge];
  const data = ["! XPM2", `${BAR_W} ${BAR_H} 4 1`, ". c none", "a c #4A4A4A", "b c #FFFFFF", "c c #9A9A9A", ...rows].join("\n");
  const element: Element = { id: "daybar", type: "xpmbitmap", data, x: BAR_X, y: BAR_Y, align: "top_left", display: "back", z_index: 1 };
  lastBar = { entries, focus, mark, element };
  return element;
}

function rows(view: Back, board: Board): Element[] {
  const out: Element[] = [];
  const count = view.message === null ? ROWS : ROWS - 1;
  const first = Math.max(0, Math.min(board.entries.length - count, view.focus - 1));
  for (let k = 0; k < count; k += 1) {
    const i = first + k;
    const entry = board.entries[i];
    if (entry === undefined) continue;
    const y = ROW_Y + k * ROW_PITCH;
    const lit = i === board.nowIndex;
    const looked = i === view.focus && !lit;
    const color = lit ? BLACK : looked ? BRIGHT : i < board.nowIndex ? DIM : LIGHT;
    const row = { id: `row${k}bg`, type: "rectangle", x: 0, y: y + 1, width: BACK_WIDTH, height: 11, align: "top_left", display: "back", z_index: 1 } as const;
    if (lit) out.push({ ...row, fill: "solid", fill_colors: [BRIGHT] });
    if (looked) out.push({ ...row, fill: "none", border_width: 1, border_color: BRIGHT });
    const name = entry.day === "tomorrow" ? `${entry.block.name}, tomorrow` : entry.block.name;
    out.push({ id: `row${k}t`, type: "text", text: clockLong(entry.block.minutes, view.hour24), font: "normal", color, x: TIME_RIGHT, y, align: "top_right", display: "back", z_index: 2 });
    out.push({ id: `row${k}n`, type: "text", text: name, font: "normal", color, x: NAME_X, y, align: "top_left", display: "back", width: NAME_ROOM, z_index: 2 });
  }
  return out;
}

/** The lines shown in place of the list when today's plan has nothing that could be read, before `where`. */
export const HOW_TO = ["Nothing in this plan could be read.", "Give each row an activity and a time,", "in the bar's web page:"];
/** The how-to's lines, by their top: one small line height apart, the last clear of the message line. */
const HOW_TO_Y = 11;
const HOW_TO_PITCH = 9;

export function back(view: Back, time: number): Element[] {
  const out: Element[] = [
    label("title", view.title, 0, DIM),
    { id: "clock", type: "text", text: view.clock, font: "bold", color: BRIGHT, x: BACK_WIDTH - 2, y: -1, align: "top_right", display: "back", z_index: 2 },
  ];
  view.help.forEach((line, i) => {
    if (line !== "") out.push(label(`help${i}`, line, HELP_Y[i], DIM));
  });
  if (view.loading) return out;
  if (view.message !== null) out.push(label("message", view.message, MESSAGE_Y, LIGHT));
  if (view.board === null) {
    [...HOW_TO, view.where].forEach((line, k) => out.push(label(`howto${k}`, line, HOW_TO_Y + k * HOW_TO_PITCH, k === 0 ? BRIGHT : LIGHT)));
    return out;
  }
  const bar = dayBar(view.board.entries, view.focus, view.board.nowIndex, time);
  if (bar !== null) out.push(bar);
  return [...out, ...rows(view, view.board)];
}
