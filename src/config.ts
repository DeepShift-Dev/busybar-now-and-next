// The app's settings, read when it starts and again every 4 seconds, so a day set in the BUSY Bar's web page shows on
// the board without a restart, on every screen. A copy of the last settings read is kept on the bar (src/store.ts), so
// the board is drawn at once at the next launch; with no copy, the app waits for the bar's answer, and goes on with the
// defaults (the sample days) should it be slow.
import { ROWS, type Row } from "./day.ts";
import { SAMPLE_WEEKDAY, SAMPLE_WEEKEND } from "./samples.ts";
import { createTimer } from "./timer.ts";

export interface Config {
  /** The two plans' rows: a time and an activity each, as set in the web page (the samples until changed). */
  readonly weekday: readonly Row[];
  readonly weekend: readonly Row[];
  /** The days of the week (0 Sunday to 6 Saturday) the weekend plan is for. */
  readonly weekendDays: readonly number[];
  /** Minutes before the next block that its heads-up begins; 0 for none. */
  readonly headsUp: number;
  readonly sounds: boolean;
  readonly hour24: boolean;
  /** Show tips: Always (true) shows the hint cards at every launch; Once (false) only until they are seen. */
  readonly showTips: boolean;
}

export const DEFAULTS: Config = { weekday: SAMPLE_WEEKDAY, weekend: SAMPLE_WEEKEND, weekendDays: [0, 6], headsUp: 5, sounds: true, hour24: false, showTips: false };

const WEEKEND_DAYS: Record<string, readonly number[]> = { satsun: [0, 6], frisat: [5, 6], never: [] };
const HEADS_UP: readonly number[] = [0, 2, 5, 10];

/**
 * A plan's rows from its group in the settings (Weekday plan or Weekend plan: time1 and activity1 to time10 and
 * activity10). A group or a row missing from the answer gives the sample's.
 */
function rowsFrom(group: unknown, sample: readonly Row[]): readonly Row[] {
  const values = group !== null && typeof group === "object" ? (group as Record<string, unknown>) : {};
  const rows: Row[] = [];
  for (let i = 0; i < ROWS; i += 1) {
    const time = values[`time${i + 1}`];
    const name = values[`activity${i + 1}`];
    rows.push({ time: typeof time === "string" ? time : sample[i].time, name: typeof name === "string" ? name : sample[i].name });
  }
  return rows;
}

/** The settings from the bar's answer: anything missing or strange gives its default. */
export function configFrom(values: Record<string, unknown>): Config {
  const headsUp = Number(values.headsup);
  return {
    weekday: rowsFrom(values.weekday, SAMPLE_WEEKDAY),
    weekend: rowsFrom(values.weekend, SAMPLE_WEEKEND),
    weekendDays: WEEKEND_DAYS[String(values.weekend_days)] ?? DEFAULTS.weekendDays,
    headsUp: HEADS_UP.includes(headsUp) ? headsUp : DEFAULTS.headsUp,
    sounds: values.sounds !== false,
    hour24: values.hour24 === true,
    showTips: values.show_tips === "always",
  };
}

/**
 * The settings as the bar gives them, from what was read: the copy kept between launches. configFrom reads it back as
 * it was (tests/settings.test.ts checks it).
 */
export function valuesOf(config: Config): Record<string, unknown> {
  const group = (rows: readonly Row[]): Record<string, string> => {
    const out: Record<string, string> = {};
    rows.forEach((row, i) => {
      out[`activity${i + 1}`] = row.name;
      out[`time${i + 1}`] = row.time;
    });
    return out;
  };
  const days = Object.keys(WEEKEND_DAYS).find((key) => WEEKEND_DAYS[key].join() === config.weekendDays.join());
  return {
    weekday: group(config.weekday),
    weekend: group(config.weekend),
    weekend_days: days ?? "satsun",
    headsup: String(config.headsUp),
    sounds: config.sounds,
    hour24: config.hour24,
    show_tips: config.showTips ? "always" : "once",
  };
}

function sameConfig(a: Config, b: Config): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** How often the settings are read again: a change made in the web page shows within this, on every screen. */
const READ_EVERY_MS = 4000;
/** How long the start waits for the settings before going on with the defaults. */
const FIRST_WAIT_MS = 1500;
/**
 * New settings are kept this long after they came, once they stop changing: the board is drawn first, and a day being
 * typed in the web page is written to the bar's flash once, not at every change.
 */
const KEEP_AFTER_MS = 3000;

/** The copy of the settings kept between launches: the one kept last, or null, and how to keep a new one. */
export interface Kept {
  readonly config: Config | null;
  keep(config: Config): void;
}

/**
 * Reads the settings now and every few seconds, and calls `use` with them at the start and again whenever they
 * change. At the start: at once with the kept copy when there is one; otherwise with the bar's answer, or with the
 * defaults should the bar be slow. Settings the bar gave that differ from the kept copy are kept a moment later, or
 * when it stops (never the defaults). Returns the function that stops it.
 */
export function watchConfig(
  read: () => Promise<Record<string, unknown>>,
  use: (config: Config) => void,
  report: (err: unknown) => void,
  kept: Kept,
): () => void {
  const again = createTimer();
  const wait = createTimer();
  const keepLater = createTimer();
  let current: Config | null = null;
  let copy = kept.config;
  /** Settings from the bar not kept yet. */
  let unkept: Config | null = null;
  let stopped = false;
  /** A run of failed reads is reported once. */
  let failing = false;

  const take = (config: Config): void => {
    wait.cancel();
    if (current !== null && sameConfig(current, config)) return;
    current = config;
    use(config);
  };

  const keepNow = (): void => {
    keepLater.cancel();
    if (unkept !== null) kept.keep(unkept);
    unkept = null;
  };

  const readNow = async (): Promise<void> => {
    try {
      const config = configFrom(await read());
      failing = false;
      if (stopped) return;
      take(config);
      if (copy === null || !sameConfig(copy, config)) {
        copy = config;
        unkept = config;
        keepLater.start(KEEP_AFTER_MS, keepNow);
      }
    } catch (err) {
      if (!failing) report(err);
      failing = true;
    } finally {
      if (!stopped) again.start(READ_EVERY_MS, () => void readNow());
    }
  };

  if (copy !== null) {
    take(copy);
  } else {
    wait.start(FIRST_WAIT_MS, () => {
      if (current === null) take(DEFAULTS);
    });
  }
  void readNow();
  return () => {
    stopped = true;
    again.cancel();
    wait.cancel();
    keepNow();
  };
}
