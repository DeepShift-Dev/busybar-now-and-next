// Where the day stands: which block is happening now and which comes next, as a pure function of the time. The app
// asks every minute and after every control, so a restart, a clock that jumps or a change typed in the web page all
// land on the right block with no special cases. Pure: tests/plan.test.ts runs it away from the bar.
import type { Block, Day } from "./day.ts";

export type PlanName = "weekday" | "weekend";

/** The two plans the app has: typed in the web page, or the samples while nothing is typed. */
export interface Plans {
  readonly weekday: Day;
  readonly weekend: Day;
  /** True while the samples are in use. */
  readonly sample: boolean;
  /** False when one plan serves every day: then there is nothing to switch to. */
  readonly two: boolean;
  /** The days of the week (0 Sunday to 6 Saturday) the weekend plan is for. */
  readonly weekendDays: readonly number[];
}

/** A plan chosen on the bar for one day only (the OK button): a school holiday on a weekday. */
export interface Override {
  /** The local day it is for, counted from 1 January 1970. */
  readonly day: number;
  readonly plan: PlanName;
}

/** A block on a particular day. */
export interface Entry {
  readonly block: Block;
  /** When it begins, in ms since 1970. */
  readonly start: number;
  /** The day it belongs to, seen from the day shown. */
  readonly day: "yesterday" | "today" | "tomorrow";
}

export interface Board {
  /** The day shown, counted from 1 January 1970, and its plan. */
  readonly day: number;
  readonly plan: PlanName;
  /** True when the OK button chose today's plan, not the days of the week. */
  readonly overridden: boolean;
  /**
   * The day's blocks, with what runs either side of it so there is always a next: before the day's first block,
   * last night's last block comes first; otherwise tomorrow's first block comes last.
   */
  readonly entries: readonly Entry[];
  /** Which entry is happening now; entries[nowIndex + 1] is next. */
  readonly nowIndex: number;
  /** Whole minutes until the next block, counted up: 1 in its last minute. */
  readonly untilNext: number;
}

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** The local day (since 1 January 1970) of a moment, for a zone offset in minutes as getTimezoneOffset gives it. */
export function localDay(time: number, zoneOffset: number): number {
  return Math.floor((time - zoneOffset * MINUTE) / DAY);
}

/** 0 Sunday to 6 Saturday. 1 January 1970 was a Thursday. */
export function weekday(day: number): number {
  return (((day + 4) % 7) + 7) % 7;
}

/** The plan a day has by the days of the week. */
export function usualPlan(day: number, plans: Plans): PlanName {
  return plans.weekendDays.includes(weekday(day)) ? "weekend" : "weekday";
}

/** The plan a day has: the one chosen with OK for it, or its usual one. */
export function planFor(day: number, plans: Plans, override: Override | null): PlanName {
  return override !== null && override.day === day ? override.plan : usualPlan(day, plans);
}

function blocksOf(day: number, plans: Plans, override: Override | null): readonly Block[] {
  return plans[planFor(day, plans, override)].blocks;
}

/** When a block on a local day begins, in ms since 1970. */
function startOf(day: number, block: Block, zoneOffset: number): number {
  return day * DAY + block.minutes * MINUTE + zoneOffset * MINUTE;
}

/**
 * The board at a moment; null when today's plan has no block that could be read (the screens then say what to fix).
 * When the day before or after has nothing readable, today's own last or first block stands in for its neighbour's,
 * so a good day is never lost to a broken one next to it.
 */
export function boardAt(time: number, zoneOffset: number, plans: Plans, override: Override | null): Board | null {
  const today = localDay(time, zoneOffset);
  const todays = blocksOf(today, plans, override);
  if (todays.length === 0) return null;
  const entries: Entry[] = [];
  let nowIndex = 0;
  if (time < startOf(today, todays[0], zoneOffset)) {
    // Before the day's first block: last night's last block is still on.
    const lastNight = blocksOf(today - 1, plans, override);
    const last = lastNight.length > 0 ? lastNight[lastNight.length - 1] : todays[todays.length - 1];
    entries.push({ block: last, start: startOf(today - 1, last, zoneOffset), day: "yesterday" });
    for (const block of todays) entries.push({ block, start: startOf(today, block, zoneOffset), day: "today" });
  } else {
    for (const block of todays) {
      const start = startOf(today, block, zoneOffset);
      if (start <= time) nowIndex = entries.length;
      entries.push({ block, start, day: "today" });
    }
    const tomorrow = blocksOf(today + 1, plans, override);
    const first = tomorrow.length > 0 ? tomorrow[0] : todays[0];
    entries.push({ block: first, start: startOf(today + 1, first, zoneOffset), day: "tomorrow" });
  }
  const plan = planFor(today, plans, override);
  const untilNext = Math.max(1, Math.ceil((entries[nowIndex + 1].start - time) / MINUTE));
  return { day: today, plan, overridden: plan !== usualPlan(today, plans), entries, nowIndex, untilNext };
}

/** Whether two boards show the same block now: when they do not, the block has changed. */
export function sameNow(a: Board, b: Board): boolean {
  const x = a.entries[a.nowIndex];
  const y = b.entries[b.nowIndex];
  return x.start === y.start && x.block.name === y.block.name;
}

/** The index of the entry that begins at `start`, or null when the board no longer has it. */
export function entryAt(board: Board, start: number): number | null {
  const index = board.entries.findIndex((entry) => entry.start === start);
  return index < 0 ? null : index;
}
