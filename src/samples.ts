// The plans the app runs on: the rows set in the web page. The rows start filled with two sample days (the settings'
// defaults, tests/settings.test.ts checks they match), so the app shows a whole family day from its first launch and
// every row shows how to fill it in. Pure: tests/plan.test.ts uses it.
import { hasRows, readRows, type Row } from "./day.ts";
import type { Plans } from "./plan.ts";

const rows = (pairs: readonly (readonly [string, string])[]): readonly Row[] => pairs.map(([time, name]) => ({ time, name }));

/** A school day, the Weekday plan's rows as they come. */
export const SAMPLE_WEEKDAY = rows([
  ["07:00", "Wake up"], ["07:30", "Breakfast"], ["08:00", "School"], ["15:30", "Snack"], ["16:00", "Homework"],
  ["17:00", "Play"], ["18:00", "Dinner"], ["19:00", "Bath"], ["19:30", "Story"], ["20:00", "Bed"],
]);

/** A weekend day, the Weekend plan's rows as they come. */
export const SAMPLE_WEEKEND = rows([
  ["08:00", "Wake up"], ["08:30", "Pancakes"], ["09:30", "Park"], ["12:00", "Lunch"], ["13:00", "Quiet time"],
  ["14:00", "Swimming"], ["16:00", "Screen time"], ["18:00", "Dinner"], ["19:00", "Bath"], ["20:00", "Bed"],
]);

const same = (a: readonly Row[], b: readonly Row[]): boolean =>
  a.length === b.length && a.every((row, i) => row.time === b[i].time && row.name.trim() === b[i].name);

/**
 * The plans from the two plans' rows. Both still the samples, or both emptied: the samples. One emptied: the other,
 * every day. Otherwise each for its days.
 */
export function choosePlans(weekdayRows: readonly Row[], weekendRows: readonly Row[], weekendDays: readonly number[]): Plans {
  const usedWeekday = hasRows(weekdayRows);
  const usedWeekend = hasRows(weekendRows);
  if ((!usedWeekday && !usedWeekend) || (same(weekdayRows, SAMPLE_WEEKDAY) && same(weekendRows, SAMPLE_WEEKEND))) {
    return { weekday: readRows(SAMPLE_WEEKDAY), weekend: readRows(SAMPLE_WEEKEND), sample: true, two: true, weekendDays };
  }
  const weekday = readRows(usedWeekday ? weekdayRows : weekendRows);
  const two = usedWeekday && usedWeekend;
  // One object for a plan that serves every day: its rows not read are then counted once.
  const weekend = two ? readRows(weekendRows) : weekday;
  return { weekday, weekend, sample: false, two, weekendDays: two ? weekendDays : [] };
}
