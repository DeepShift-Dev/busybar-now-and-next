// A plan's rows as the web page gives them: src/day.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { minutesOf, readRows } from "../src/day.ts";
import { rows } from "./rows.ts";

test("reads each row's time and activity, in order of time", () => {
  const day = readRows(rows("07:30 Breakfast, 08:00 School, 15:30 Snack, 16:00 Homework, 18:00 Dinner, 19:30 Bath, 20:00 Bed"));
  assert.deepEqual(day.problems, []);
  assert.deepEqual(day.blocks.map((b) => b.name), ["Breakfast", "School", "Snack", "Homework", "Dinner", "Bath", "Bed"]);
  assert.deepEqual(day.blocks.map((b) => b.minutes), [450, 480, 930, 960, 1080, 1170, 1200]);
  assert.deepEqual(day.blocks.map((b) => b.picture), ["breakfast", "school", "snack", "homework", "dinner", "bath", "bed"]);
});

test("rows filled in any order are put in order of time; empty activities are left out", () => {
  const day = readRows([
    { time: "18:00", name: "Dinner" },
    { time: "07:00", name: "" },
    { time: "07:00", name: "  wake up  " },
    { time: "12:00", name: "Lunch" },
  ]);
  assert.deepEqual(day.blocks.map((b) => [b.minutes, b.name]), [[420, "Wake up"], [720, "Lunch"], [1080, "Dinner"]]);
});

test("the time picker's values, and what it never sends", () => {
  assert.equal(minutesOf("00:00"), 0);
  assert.equal(minutesOf("07:05"), 425);
  assert.equal(minutesOf("7:05"), 425);
  assert.equal(minutesOf("23:59"), 1439);
  assert.equal(minutesOf("19:30:00"), 1170);
  assert.equal(minutesOf("24:00"), null);
  assert.equal(minutesOf("12:60"), null);
  assert.equal(minutesOf(""), null);
  assert.equal(minutesOf("noon"), null);
});

test("says which rows cannot be read, and why", () => {
  const day = readRows(rows("07:30 Breakfast, Lie in, 25:00 Party, 08:00 School, 08:00 Bus, 09:00 A very long activity name indeed"));
  assert.deepEqual(day.blocks.map((b) => b.name), ["Breakfast", "School", "A very long activity name indeed"]);
  assert.deepEqual(day.problems, [
    { text: "Lie in", trouble: "no time" },
    { text: "Party", trouble: "no such time" },
    { text: "Bus", trouble: "same time" },
  ]);
  assert.equal(readRows([{ time: "", name: "A very long activity with no time" }]).problems[0].text, "A very long activit...");
});

test("letters the bar cannot draw are replaced or left out, and the first letter is a capital", () => {
  const day = readRows([{ time: "08:00", name: "“quiet” time – café" }]);
  assert.equal(day.blocks[0].name, '"quiet" time - caf');
  assert.deepEqual(readRows(rows("")), { blocks: [], problems: [] });
});
