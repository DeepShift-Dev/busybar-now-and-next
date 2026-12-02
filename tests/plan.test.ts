// Where the day stands: src/plan.ts, with the plans of src/samples.ts and the words of src/words.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { boardAt, entryAt, localDay, sameNow, weekday, type Override } from "../src/plan.ts";
import { choosePlans, SAMPLE_WEEKDAY, SAMPLE_WEEKEND } from "../src/samples.ts";
import { clock, clockLong, minutesOfDay, wait } from "../src/words.ts";
import { rows } from "./rows.ts";

/** Pacific time in November: getTimezoneOffset says 480. */
const PT = 480;
const SAT_SUN = [0, 6];
/** A local time on a date, as ms since 1970, in a zone offset. */
const at = (date: string, time: string, offset = PT): number => Date.parse(`${date}T${time}:00Z`) + offset * 60000;

const plans = choosePlans(rows("07:00 Wake up, 08:00 School, 15:30 Snack, 18:00 Dinner, 20:00 Bed"), rows("08:00 Wake up, 09:00 Park, 21:00 Bed"), SAT_SUN);

const nowName = (when: number, override: Override | null = null): string => {
  const board = boardAt(when, PT, plans, override);
  assert.ok(board);
  return board.entries[board.nowIndex].block.name;
};

test("days and weekdays in the bar's zone", () => {
  // Monday 30 November 2026.
  const monday = localDay(at("2026-11-30", "23:59"), PT);
  assert.equal(weekday(monday), 1);
  assert.equal(localDay(at("2026-12-01", "00:00"), PT), monday + 1);
});

test("the block now, and the next one", () => {
  const board = boardAt(at("2026-11-30", "16:10"), PT, plans, null);
  assert.ok(board);
  assert.equal(board.plan, "weekday");
  assert.equal(board.entries[board.nowIndex].block.name, "Snack");
  assert.equal(board.entries[board.nowIndex + 1].block.name, "Dinner");
  assert.equal(board.untilNext, 110);
  // A block begins on its minute.
  assert.equal(nowName(at("2026-11-30", "17:59")), "Snack");
  assert.equal(nowName(at("2026-11-30", "18:00")), "Dinner");
});

test("the last block runs through the night, into the next day's plan", () => {
  const late = boardAt(at("2026-11-30", "23:30"), PT, plans, null);
  assert.ok(late);
  assert.equal(late.entries[late.nowIndex].block.name, "Bed");
  assert.equal(late.entries[late.nowIndex + 1].day, "tomorrow");
  assert.equal(late.untilNext, 7 * 60 + 30);
  // Friday night's bed is followed by Saturday's later start; early on Saturday it is still Friday's bed.
  const early = boardAt(at("2026-12-05", "07:00"), PT, plans, null);
  assert.ok(early);
  assert.equal(early.plan, "weekend");
  assert.equal(early.nowIndex, 0);
  assert.equal(early.entries[0].day, "yesterday");
  assert.equal(early.entries[0].block.name, "Bed");
  assert.equal(early.entries[1].block.name, "Wake up");
  assert.equal(early.untilNext, 60);
});

test("in its last minute a block has one minute left", () => {
  const board = boardAt(at("2026-11-30", "17:59") + 30000, PT, plans, null);
  assert.equal(board?.untilNext, 1);
});

test("the OK button's plan for one day", () => {
  const day = localDay(at("2026-11-30", "10:00"), PT);
  const holiday: Override = { day, plan: "weekend" };
  assert.equal(nowName(at("2026-11-30", "10:00"), holiday), "Park");
  const board = boardAt(at("2026-11-30", "10:00"), PT, plans, holiday);
  assert.equal(board?.overridden, true);
  assert.equal(board?.plan, "weekend");
  // The next day goes back to its own plan.
  assert.equal(nowName(at("2026-12-01", "10:00"), holiday), "School");
});

test("a block change is a change of the block now", () => {
  const a = boardAt(at("2026-11-30", "15:29"), PT, plans, null);
  const b = boardAt(at("2026-11-30", "15:30"), PT, plans, null);
  const c = boardAt(at("2026-11-30", "15:45"), PT, plans, null);
  assert.ok(a && b && c);
  assert.equal(sameNow(a, b), false);
  assert.equal(sameNow(b, c), true);
});

test("which plans run", () => {
  // The rows as they come are the samples; so are two emptied plans.
  for (const samples of [choosePlans(SAMPLE_WEEKDAY, SAMPLE_WEEKEND, SAT_SUN), choosePlans(rows(""), rows(""), SAT_SUN)]) {
    assert.equal(samples.sample, true);
    assert.equal(samples.two, true);
    assert.deepEqual(samples.weekday.blocks.map((b) => b.name).slice(0, 3), ["Wake up", "Breakfast", "School"]);
  }
  const samples = choosePlans(SAMPLE_WEEKDAY, SAMPLE_WEEKEND, SAT_SUN);
  // One row changed, in either plan: the family's own plans.
  const changed = SAMPLE_WEEKEND.map((row, i) => (i === 1 ? { ...row, name: "Waffles" } : row));
  const own = choosePlans(SAMPLE_WEEKDAY, changed, SAT_SUN);
  assert.equal(own.sample, false);
  assert.equal(own.weekend.blocks[1].name, "Waffles");
  assert.equal(own.weekday.blocks[0].name, "Wake up");
  assert.ok(samples.weekday.blocks.length > 8 && samples.weekend.blocks.length > 8);
  assert.deepEqual([...samples.weekday.problems, ...samples.weekend.problems], []);
  // One plan typed: every day, and nothing to switch to.
  const one = choosePlans(rows("09:00 Work, 17:00 Home"), rows(""), SAT_SUN);
  assert.equal(one.sample, false);
  assert.equal(one.two, false);
  assert.equal(one.weekend, one.weekday);
  const weekendOnly = choosePlans(rows(""), rows("09:00 Park, Brekfast"), SAT_SUN);
  assert.equal(weekendOnly.weekday.blocks[0].name, "Park");
  // One plan, one list of parts not read.
  assert.equal(weekendOnly.weekend, weekendOnly.weekday);
});

test("a plan with nothing readable has no board", () => {
  const broken = choosePlans(rows("Breakfast, School"), rows(""), SAT_SUN);
  assert.equal(boardAt(at("2026-11-30", "10:00"), PT, broken, null), null);
});

test("a broken plan next door does not break a good day", () => {
  const halfBroken = choosePlans(rows("07:00 Wake up, 08:00 School, 20:00 Bed"), rows("Sleep in, Pancakes, Park"), SAT_SUN);
  // Friday evening: tomorrow's plan cannot be read, so today's own first block stands in as next.
  const friday = boardAt(at("2026-12-04", "21:00"), PT, halfBroken, null);
  assert.equal(friday?.entries[friday.nowIndex].block.name, "Bed");
  assert.equal(friday?.entries[friday.nowIndex + 1].block.name, "Wake up");
  // Monday before waking: last night's plan cannot be read, so today's own last block stands in.
  const monday = boardAt(at("2026-12-07", "06:00"), PT, halfBroken, null);
  assert.equal(monday?.entries[0].block.name, "Bed");
  // Saturday itself has nothing readable.
  assert.equal(boardAt(at("2026-12-05", "10:00"), PT, halfBroken, null), null);
});

test("a block looked at is found by its start, after the board is worked out again", () => {
  const board = boardAt(at("2026-11-30", "10:00"), PT, plans, null);
  assert.ok(board);
  const dinner = board.entries.find((entry) => entry.block.name === "Dinner");
  assert.ok(dinner);
  const later = boardAt(at("2026-11-30", "16:00"), PT, plans, null);
  assert.ok(later);
  assert.equal(later.entries[entryAt(later, dinner.start) ?? -1].block.name, "Dinner");
  const tomorrow = boardAt(at("2026-12-01", "10:00"), PT, plans, null);
  assert.ok(tomorrow);
  assert.equal(entryAt(tomorrow, dinner.start), null);
});

test("times and waits in words", () => {
  assert.equal(clock(18 * 60, false), "6:00");
  assert.equal(clock(18 * 60 + 5, true), "18:05");
  assert.equal(clock(30, false), "12:30");
  assert.equal(clock(12 * 60, false), "12:00");
  assert.equal(clockLong(9 * 60 + 30, false), "9:30 am");
  assert.equal(clockLong(12 * 60, false), "12:00 pm");
  assert.equal(clockLong(0, false), "12:00 am");
  assert.equal(wait(5), "5 min");
  assert.equal(wait(60), "1 h");
  assert.equal(wait(80), "1 h 20 min");
  assert.equal(minutesOfDay(at("2026-11-30", "06:45"), PT), 405);
});
