// The settings, the copy of them kept between launches, the controls and the bar's time zone: src/config.ts,
// src/store.ts, src/input.ts, src/zone.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { configFrom, DEFAULTS, valuesOf, watchConfig, type Config } from "../src/config.ts";
import { ROWS } from "../src/day.ts";
import { SAMPLE_WEEKDAY, SAMPLE_WEEKEND } from "../src/samples.ts";
import { createDecoder, HOLD_REPEATS, type InputEvent } from "../src/input.ts";
import { createZone, offsetFromStamp } from "../src/zone.ts";

test("settings from the bar's answer, with defaults for anything missing or strange", () => {
  assert.deepEqual(configFrom({}), DEFAULTS);
  const weekday = { time1: "06:45", activity1: "Wake up", time2: "07:15", activity2: "", time3: 9, activity3: null };
  const config = configFrom({ weekday, weekend: "old text", weekend_days: "frisat", headsup: "10", sounds: false, hour24: true, show_tips: "always" });
  assert.deepEqual(config.weekday.slice(0, 3), [
    { time: "06:45", name: "Wake up" },
    { time: "07:15", name: "" },
    // A value that is not text gives the sample's row.
    SAMPLE_WEEKDAY[2],
  ]);
  assert.equal(config.weekday.length, ROWS);
  assert.deepEqual(config.weekday.slice(3), SAMPLE_WEEKDAY.slice(3));
  // A plan that is not a group (an older settings file) gives the sample's rows.
  assert.deepEqual(config.weekend, SAMPLE_WEEKEND);
  assert.deepEqual({ ...config, weekday: [], weekend: [] }, { weekday: [], weekend: [], weekendDays: [5, 6], headsUp: 10, sounds: false, hour24: true, showTips: true });
  assert.equal(configFrom({ show_tips: "once" }).showTips, false);
  assert.equal(configFrom({ show_tips: "sometimes" }).showTips, false);
  assert.equal(configFrom({ headsup: "7" }).headsUp, DEFAULTS.headsUp);
  assert.deepEqual(configFrom({ weekend_days: "never" }).weekendDays, []);
});

test("the settings file: two groups of ten rows that start as the sample days, and every field the app reads", () => {
  const file = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(file.fields), ["weekday", "weekend", "weekend_days", "headsup", "sounds", "hour24", "show_tips"]);
  for (const [plan, sample] of [["weekday", SAMPLE_WEEKDAY], ["weekend", SAMPLE_WEEKEND]] as const) {
    const group = file.fields[plan];
    assert.equal(group.type, "group");
    const ids = Object.keys(group.fields);
    assert.equal(ids.length, ROWS * 2);
    for (let i = 0; i < ROWS; i += 1) {
      const time = group.fields[`time${i + 1}`];
      const activity = group.fields[`activity${i + 1}`];
      // The activity's name above its time in the web page: the name first.
      assert.deepEqual([ids[i * 2], ids[i * 2 + 1]], [`activity${i + 1}`, `time${i + 1}`], "each activity above its time");
      assert.deepEqual([time.type, time.label, time.default], ["time", `Time ${i + 1}`, sample[i].time]);
      assert.deepEqual([activity.type, activity.label, activity.default], ["string", `Activity ${i + 1}`, sample[i].name]);
      // Labels short enough for the bar's Setup screen (about 14 letters beside a value).
      assert.ok(activity.label.length <= 14 && activity.max_length <= 20);
    }
  }
  // Read through configFrom, the file's defaults give the defaults the app starts with.
  const values: Record<string, unknown> = {};
  for (const [id, field] of Object.entries(file.fields) as [string, { type: string; default: unknown; fields?: Record<string, { default: unknown }> }][]) {
    values[id] = field.type === "group" ? Object.fromEntries(Object.entries(field.fields ?? {}).map(([key, f]) => [key, f.default])) : field.default;
  }
  assert.deepEqual(configFrom(values), DEFAULTS);
});

test("the copy of the settings kept between launches reads back as it was", () => {
  assert.deepEqual(configFrom(valuesOf(DEFAULTS)), DEFAULTS);
  const weekday = { time1: "06:45", activity1: "Wake up", time2: "07:15", activity2: "Breakfast" };
  for (const days of ["satsun", "frisat", "never"]) {
    const config = configFrom({ weekday, weekend_days: days, headsup: "10", sounds: false, hour24: true, show_tips: "always" });
    assert.deepEqual(configFrom(valuesOf(config)), config, days);
    // Through the text it is kept as.
    assert.deepEqual(configFrom(JSON.parse(JSON.stringify(valuesOf(config)))), config, days);
  }
});

/** Lets the promises waiting to run go first. */
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

test("with a copy kept: the board's settings at once, and kept again only when the bar's differ", async () => {
  const copy = configFrom({ weekday: { time1: "06:45", activity1: "Wake up" } });
  const used: Config[] = [];
  const kept: Config[] = [];
  let answer: Record<string, unknown> = valuesOf(copy);
  const stop = watchConfig(async () => answer, (c) => used.push(c), assert.fail, { config: copy, keep: (c) => kept.push(c) });
  // At once, before the bar has answered.
  assert.deepEqual(used, [copy]);
  await settle();
  // The bar gave the same: nothing new to use or keep.
  assert.deepEqual([used.length, kept.length], [1, 0]);
  stop();
  // The day retyped in the web page while the app was closed: the board takes the bar's, and it is kept.
  answer = { ...valuesOf(copy), hour24: true };
  const stop2 = watchConfig(async () => answer, (c) => used.push(c), assert.fail, { config: copy, keep: (c) => kept.push(c) });
  await settle();
  // Kept a moment later (the board is drawn first), or when the app closes.
  assert.equal(kept.length, 0);
  stop2();
  assert.deepEqual(used.slice(1), [copy, { ...copy, hour24: true }]);
  assert.deepEqual(kept, [{ ...copy, hour24: true }]);
});

test("with no copy kept: the bar's settings when they come, and the defaults never kept", async () => {
  const used: Config[] = [];
  const kept: Config[] = [];
  let answered: (values: Record<string, unknown>) => void = () => undefined;
  const stop = watchConfig(() => new Promise((done) => (answered = done)), (c) => used.push(c), assert.fail, { config: null, keep: (c) => kept.push(c) });
  // Nothing before the bar answers: the front display stays dark.
  assert.deepEqual(used, []);
  answered(valuesOf(DEFAULTS));
  await settle();
  stop();
  assert.deepEqual([used, kept], [[DEFAULTS], [DEFAULTS]]);
  // A bar too slow to answer: the defaults are used, and not kept.
  const slow: Config[] = [];
  const stop2 = watchConfig(() => new Promise(() => undefined), (c) => slow.push(c), assert.fail, { config: null, keep: (c) => kept.push(c) });
  await new Promise((done) => setTimeout(done, 1600));
  stop2();
  assert.deepEqual([slow, kept.length], [[DEFAULTS], 1]);
  // Left open, the bar's settings are kept 3 seconds after they came.
  const later: Config[] = [];
  const stop3 = watchConfig(async () => valuesOf({ ...DEFAULTS, sounds: false }), () => undefined, assert.fail, { config: DEFAULTS, keep: (c) => later.push(c) });
  await settle();
  assert.equal(later.length, 0);
  await new Promise((done) => setTimeout(done, 3100));
  assert.deepEqual(later, [{ ...DEFAULTS, sounds: false }]);
  stop3();
  // Nothing more to keep when it stops.
  assert.equal(later.length, 1);
});

test("a short press and a slow one count once each; the wheel gives one block a click", () => {
  const decode = createDecoder();
  assert.deepEqual(decode({ key: "encoder", action: "clockwise", delta: 1 }), { kind: "turn", delta: 1 });
  assert.deepEqual(decode({ key: "encoder", action: "counterclockwise", delta: -1 }), { kind: "turn", delta: -1 });
  assert.deepEqual(decode({ key: "start", action: "short" }), { kind: "start" });
  assert.deepEqual(decode({ key: "ok", action: "short" }), { kind: "ok" });
  assert.deepEqual(decode({ key: "back", action: "short" }), { kind: "back" });
  // Held past 0.3 s, Start/Pause and Back send long instead of short: it counts the same, once; repeats count nothing.
  assert.deepEqual(decode({ key: "start", action: "long" }), { kind: "start" });
  assert.deepEqual(decode({ key: "back", action: "long" }), { kind: "back" });
  for (const action of ["press", "release", "repeat"]) assert.equal(decode({ key: "start", action }), null);
  // A short OK's release counts for nothing.
  assert.equal(decode({ key: "ok", action: "release" }), null);
});

test("OK held about a second is a hold; let go sooner, it is a press, at the release", () => {
  const run = (events: readonly InputEvent[]) => {
    const decode = createDecoder();
    return events.map(decode).filter((intent) => intent !== null);
  };
  const ok = (action: string): InputEvent => ({ key: "ok", action });
  const repeats = (count: number) => Array.from({ length: count }, () => ok("repeat"));
  // A slow press: long, a repeat, then let go.
  assert.deepEqual(run([ok("press"), ok("long"), ...repeats(1), ok("release")]), [{ kind: "ok" }]);
  assert.deepEqual(run([ok("press"), ok("long"), ...repeats(HOLD_REPEATS - 1), ok("release")]), [{ kind: "ok" }]);
  // Held on: one hold, however long, and the release counts for nothing.
  assert.deepEqual(run([ok("press"), ok("long"), ...repeats(HOLD_REPEATS), ok("release")]), [{ kind: "hold" }]);
  assert.deepEqual(run([ok("press"), ok("long"), ...repeats(HOLD_REPEATS * 4), ok("release")]), [{ kind: "hold" }]);
  // The wheel turned while OK is held changes nothing about the hold.
  assert.deepEqual(run([ok("long"), { key: "encoder", action: "clockwise", delta: 1 }, ...repeats(HOLD_REPEATS)]), [{ kind: "turn", delta: 1 }, { kind: "hold" }]);
});

test("the zone offset from the bar's clock", async () => {
  assert.equal(offsetFromStamp("2026-11-01T01:15:10-08:00"), 480);
  assert.equal(offsetFromStamp("2026-06-01T01:15:10+05:30"), -330);
  assert.equal(offsetFromStamp("2026-06-01T01:15:10Z"), 0);
  assert.equal(offsetFromStamp("2026-06-01T01:15:10"), null);
  // Daylight saving: the bar's clock moves from -07:00 to -08:00, and the app follows it.
  let stamp = "2026-11-01T01:30:00-07:00";
  const zone = createZone(async () => stamp);
  await zone.refresh();
  assert.equal(zone.offset, 420);
  stamp = "2026-11-01T01:05:00-08:00";
  assert.equal(await zone.refresh(), true);
  assert.equal(zone.offset, 480);
  // A failed read keeps what was known.
  const failing = createZone(async () => Promise.reject(new Error("socket error")));
  assert.equal(await failing.refresh(), false);
});
