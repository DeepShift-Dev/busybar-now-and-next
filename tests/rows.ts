// A plan's rows for the tests, written short: "06:45 Wake up, 15:15 Snack" gives a row for each part (its time, then
// its activity) and empty rows after them, ten in all, as the settings give them. A part with no time first ("Lie
// in") has an empty time; "25:00 Party" keeps its time as typed.
import { ROWS, type Row } from "../src/day.ts";

export function rows(text: string): Row[] {
  const parts = text === "" ? [] : text.split(/,\s*/);
  if (parts.length > ROWS) throw new Error(`${parts.length} rows: a plan has ${ROWS}`);
  const out: Row[] = parts.map((part) => {
    const found = /^(\S*:\S*)\s+(.*)$/.exec(part);
    return found === null ? { time: "", name: part } : { time: found[1], name: found[2] };
  });
  while (out.length < ROWS) out.push({ time: "12:00", name: "" });
  return out;
}
