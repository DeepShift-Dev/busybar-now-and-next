// Reads a day as a family sets it in the BUSY Bar's web page: up to ten rows, each a time from a time picker and an
// activity typed beside it. Each block runs until the next one begins. Pure: tests/day.test.ts runs it away from the bar.
import { pictureFor, type Picture } from "./pictures.ts";

/** One row of a plan as the settings give it: the time picker's "HH:MM" and the activity typed beside it. */
export interface Row {
  readonly time: string;
  readonly name: string;
}

/** The rows of each plan in the web page. */
export const ROWS = 10;

export interface Block {
  /** When it begins: minutes after midnight, 0 to 1439. */
  readonly minutes: number;
  /** The name as it is shown: printable ASCII, first letter a capital. */
  readonly name: string;
  readonly picture: Picture;
}

/** Why a row was left out. */
export type Trouble = "no time" | "no such time" | "same time";

export interface Problem {
  /** The row's activity, cut short to show. */
  readonly text: string;
  readonly trouble: Trouble;
}

export interface Day {
  /** In order of time; at least one when anything could be read. */
  readonly blocks: readonly Block[];
  readonly problems: readonly Problem[];
}

/** How much of a row that could not be read is kept to show. */
const PROBLEM_TEXT = 22;

/** Letters the web page may send that the bar's fonts lack, and what to draw instead. */
const PLAIN: Record<string, string> = { "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", " ": " " };

/** The text with only letters the BUSY Bar can draw, and single spaces. */
function plain(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const letter = PLAIN[text[i]] ?? text[i];
    const code = letter.charCodeAt(0);
    if (code >= 32 && code <= 126) out += letter;
  }
  return out.replace(/\s+/g, " ").trim();
}

/** A name as it is shown: no stray punctuation at the ends, a capital first letter (sentence case). */
function tidyName(text: string): string {
  const name = text.replace(/^[\s\-:.,]+|[\s\-:,]+$/g, "");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Minutes after midnight of a time picker's value, "07:30" (seconds after it are ignored); null when it is not one. */
export function minutesOf(time: string): number | null {
  const found = /^\s*(\d{1,2}):(\d\d)/.exec(time);
  if (found === null) return null;
  const hour = Number(found[1]);
  const minute = Number(found[2]);
  return hour > 23 || minute > 59 ? null : hour * 60 + minute;
}

function cut(text: string): string {
  return text.length <= PROBLEM_TEXT ? text : `${text.slice(0, PROBLEM_TEXT - 3)}...`;
}

/** Whether any row has an activity: a plan with none is not in use. */
export function hasRows(rows: readonly Row[]): boolean {
  return rows.some((row) => plain(row.name) !== "");
}

/**
 * Reads a plan's rows: a row with no activity is left out, the rest are put in order of time (rows may be filled in
 * any order). Two rows at the same time keep the first; a row whose time cannot be read is left out, with the reason.
 */
export function readRows(rows: readonly Row[]): Day {
  const read: { minutes: number; name: string }[] = [];
  const problems: Problem[] = [];
  for (const row of rows) {
    const name = tidyName(plain(row.name));
    if (name === "") continue;
    const minutes = minutesOf(row.time);
    if (minutes === null) problems.push({ text: cut(name), trouble: row.time.trim() === "" ? "no time" : "no such time" });
    else read.push({ minutes, name });
  }
  const order = read.map((_row, i) => i).sort((a, b) => read[a].minutes - read[b].minutes || a - b);
  const blocks: Block[] = [];
  for (const i of order) {
    const { minutes, name } = read[i];
    const previous = blocks[blocks.length - 1];
    if (previous !== undefined && previous.minutes === minutes) problems.push({ text: cut(name), trouble: "same time" });
    else blocks.push({ minutes, name, picture: pictureFor(name) });
  }
  return { blocks, problems };
}
