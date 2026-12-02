// How times and waits are written on the displays. Pure.

/** A time of day: "6:00" (or "18:00" on a 24-hour clock). Twelve-hour times leave out am and pm: the day says which. */
export function clock(minutes: number, hour24: boolean): string {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  const shown = hour24 ? hour : hour % 12 === 0 ? 12 : hour % 12;
  return `${shown}:${minute < 10 ? "0" : ""}${minute}`;
}

/** A time of day with am or pm on a 12-hour clock, for the back display's list: "6:00 pm". */
export function clockLong(minutes: number, hour24: boolean): string {
  if (hour24) return clock(minutes, true);
  return `${clock(minutes, false)} ${Math.floor(minutes / 60) % 24 < 12 ? "am" : "pm"}`;
}

/** A wait in whole minutes: "5 min", "1 h", "1 h 20 min". */
export function wait(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** Minutes after midnight of a moment, in a zone offset as getTimezoneOffset gives it. */
export function minutesOfDay(at: number, offset: number): number {
  const local = Math.floor(at / 60000) - offset;
  return ((local % 1440) + 1440) % 1440;
}
