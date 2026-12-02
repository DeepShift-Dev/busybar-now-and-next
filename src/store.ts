// What Now & Next keeps between launches: whether the first-launch hints were seen, a plan chosen for today with the
// OK button, the pictures chosen on the bar by holding OK, and a copy of the settings, so the board is drawn at once.
// Small and rarely written: every write rewrites the bar's flash. A value that does not read right counts as never saved; a write the bar refuses is reported once and
// the app goes on (it then keeps the change until it closes).
import { configFrom, valuesOf, type Config } from "./config.ts";
import { MOST_CHOSEN, PICTURES, type Picture } from "./pictures.ts";
import type { Override } from "./plan.ts";

const HINTS = "hints";
const TODAY = "today";
const CHOSEN = "pictures";
const SETTINGS = "settings";

/** True once a write has failed: a run of failures is reported once. */
let failed = false;

/** A value as saved, or null when it was never saved or cannot be read. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    if (!failed) console.error(`Now & Next could not save "${key}": ${err instanceof Error ? err.message : String(err)}`);
    failed = true;
  }
}

export function hintsSeen(): boolean {
  return read(HINTS) === "seen";
}

export function markHintsSeen(): void {
  // With Show tips on Always the cards end at every launch: the flash is written only the first time.
  if (!hintsSeen()) write(HINTS, "seen");
}

export function loadOverride(): Override | null {
  try {
    const saved = JSON.parse(read(TODAY) ?? "null") as { day?: unknown; plan?: unknown } | null;
    if (saved === null || typeof saved.day !== "number") return null;
    if (saved.plan !== "weekday" && saved.plan !== "weekend") return null;
    return { day: saved.day, plan: saved.plan };
  } catch {
    return null;
  }
}

export function saveOverride(override: Override | null): void {
  write(TODAY, JSON.stringify(override));
}

/**
 * The pictures chosen on the bar, by a block's name in lower case, oldest first. Kept as a list of pairs, so no name
 * can be mistaken for something built into an object ("constructor").
 */
export function loadChosen(): [string, Picture][] {
  const out: [string, Picture][] = [];
  try {
    const saved = JSON.parse(read(CHOSEN) ?? "[]") as unknown;
    if (!Array.isArray(saved)) return out;
    for (const pair of saved) {
      if (!Array.isArray(pair) || typeof pair[0] !== "string" || typeof pair[1] !== "string") continue;
      if ((PICTURES as readonly string[]).includes(pair[1])) out.push([pair[0], pair[1] as Picture]);
    }
  } catch {
    // Never saved, or not readable: no pictures chosen.
  }
  return out.slice(-MOST_CHOSEN);
}

export function saveChosen(pairs: readonly (readonly [string, Picture])[]): void {
  write(CHOSEN, JSON.stringify(pairs));
}

/**
 * The copy of the settings kept at the last launch, read as the bar's answer is (anything strange gives its default),
 * or null when none was kept or it cannot be read.
 */
export function loadKeptSettings(): Config | null {
  try {
    const saved = JSON.parse(read(SETTINGS) ?? "null") as unknown;
    if (saved === null || typeof saved !== "object" || Array.isArray(saved)) return null;
    return configFrom(saved as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** Keeps a copy of the settings: written only when they changed (src/config.ts compares them first). */
export function keepSettings(config: Config): void {
  write(SETTINGS, JSON.stringify(valuesOf(config)));
}
