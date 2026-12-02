// Words to pictures: src/pictures.ts.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { choose, chosenPictures, MOST_CHOSEN, PICTURES, pictureFor, useChosen, WORDS } from "../src/pictures.ts";

test("everyday words find their picture", () => {
  const cases: Record<string, string> = {
    "Wake up": "wake", "Get up": "wake", Breakfast: "breakfast", Pancakes: "breakfast", "Get dressed": "dressed",
    "Brush teeth": "teeth", "Pack bag": "backpack", "Shoes on": "shoes", School: "school", "School bus": "bus",
    Bus: "bus", "Drive to school": "car", "Pick up": "car", Snack: "snack", Lunch: "lunch", Dinner: "dinner",
    "Family dinner": "dinner", "Help cook": "cook", Homework: "homework", Spelling: "homework", Reading: "reading",
    "Bedtime story": "reading", "Piano practice": "music", "Music practice": "music", Drawing: "art",
    "Free play": "play", Toys: "play", "Video games": "games", "Screen time": "screen", "TV": "screen",
    Soccer: "sport", "Football training": "sport", Swimming: "swim", "Swimming lesson": "swim", "Bike ride": "bike",
    Park: "park", "Play outside": "park", Shopping: "shop", "Tidy room": "chores", "Walk the dog": "pet",
    "Feed the cat": "pet", "Visit Grandma": "house", Playdate: "friends", Dentist: "doctor", "Quiet time": "rest",
    Nap: "rest", Bath: "bath", Shower: "bath", Bed: "bed", "Lights out": "bed", Work: "work", "Birthday party": "party",
    "Lunch break": "lunch", Workout: "sport", "Run errands": "shop",
    // The pictures added after play-testing (Nov 29).
    "Glass of water": "drink", Juice: "drink", Potty: "potty", "Toilet time": "potty", "Brush hair": "hair",
    Haircut: "hair", Medicine: "medicine", Vitamins: "medicine", "Call Grandma": "phone", "Video call": "phone",
    "Feed the baby": "baby", "Train ride": "train", "To the airport": "plane", Camping: "camp", "Water plants": "garden",
    Gardening: "garden", Jigsaw: "puzzle", "Dance class": "dance", Ballet: "dance", "Drama club": "theater",
    "Science fair": "science", Coding: "computer", "Pizza night": "pizza", "Ice cream": "treat", Dessert: "treat",
    "Wrap presents": "gift", Beach: "beach", "Build a snowman": "snow", "Horse riding": "horse", "Pocket money": "money",
    "Fold laundry": "laundry", "Wash dishes": "dishes", "Set the table": "dishes", "Take out the trash": "trash", "Clear the table": "dishes",
    Recycling: "trash", "Picture day": "camera", "Sleepover at Grandma's": "friends", Sailing: "boat", Bathroom: "potty",
    "Pillow fight": "bed", Sandwich: "lunch", Musical: "theater", Homeschool: "school", Housework: "chores",
  };
  for (const [name, picture] of Object.entries(cases)) assert.equal(pictureFor(name), picture, name);
});

test("short words are matched whole, never inside other words", () => {
  assert.equal(pictureFor("Catch up"), "note");
  assert.equal(pictureFor("Start"), "note");
  assert.equal(pictureFor("Education"), "note");
  assert.equal(pictureFor("Teacher meeting"), "work");
  assert.equal(pictureFor("Homework"), "homework");
  assert.equal(pictureFor("Grandparents"), "house");
});

test("a longer word found inside another picks the picture when no word matches whole", () => {
  assert.equal(pictureFor("Afterschool club"), "school");
  assert.equal(pictureFor("Bathtime"), "bath");
  assert.equal(pictureFor("Showtime"), "screen");
  assert.equal(pictureFor("Tidyup"), "chores");
  assert.equal(pictureFor("Minecraft"), "art");
  // The longest word found wins: "storytime" holds "story", not just "time".
  assert.equal(pictureFor("Kidsstorytime"), "reading");
  // A word matched whole always comes first.
  assert.equal(pictureFor("Shower"), "bath");
});

test("every picture but the plain one has words, and every word's picture is a picture", () => {
  const worded = new Set(WORDS.map(([picture]) => picture));
  for (const picture of PICTURES) if (picture !== "note") assert.ok(worded.has(picture), picture);
  assert.equal(new Set(PICTURES).size, PICTURES.length);
  assert.equal(PICTURES[PICTURES.length - 1], "note");
});

test("anything else gets the plain picture", () => {
  assert.equal(pictureFor("Zzyzx"), "note");
  assert.equal(pictureFor(""), "note");
});

test("every picture has its files", () => {
  for (const name of PICTURES) {
    for (const file of [`src/images/${name}.png`, `src/images/${name}_next.png`, `src/animations/${name}.anim`]) {
      assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
    }
  }
});

/** The rule as written: the first picture in the table with a word (or phrase) in the name. */
function readingInOrder(name: string): string {
  const words = name.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word !== "");
  const matches = (word: string, part: string): boolean =>
    part.endsWith("*") ? word.startsWith(part.slice(0, -1)) : word === part || word === `${part}s` || word === `${part}es`;
  for (const [picture, list] of WORDS) {
    for (const phrase of list.split(" ")) {
      const parts = phrase.split("_");
      for (let start = 0; start + parts.length <= words.length; start += 1) {
        if (parts.every((part, i) => matches(words[start + i], part))) return picture;
      }
    }
  }
  // No word matches: the longest single word of four letters or more found inside a word, the first in the table on a tie.
  let found: { length: number; picture: string } | null = null;
  for (const [picture, list] of WORDS) {
    for (const phrase of list.split(" ")) {
      const part = phrase.replace(/\*$/, "");
      if (part.includes("_") || part.length < 4 || !words.some((word) => word.includes(part))) continue;
      if (found === null || part.length > found.length) found = { length: part.length, picture };
    }
  }
  return found === null ? "note" : found.picture;
}

test("the index finds the same picture as reading the table in order, for every word and many names", () => {
  const vocabulary = new Set<string>(["the", "a", "up", "out", "get", "check", "pick", "drop", "lights", "ready", "time", "7"]);
  for (const [, list] of WORDS) {
    for (const word of list.replace(/[_*]/g, " ").split(" ")) {
      if (word !== "") for (const form of [word, `${word}s`, `${word}es`, `${word}ing`, word.slice(0, -1)]) vocabulary.add(form);
    }
  }
  const words = [...vocabulary];
  const names = [...words, "Get up early", "Pick up the kids", "Lights out", "Check up", "Get ready for school"];
  let seed = 7;
  const next = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 3000; i += 1) names.push([words[Math.floor(next() * words.length)], words[Math.floor(next() * words.length)]].join(" "));
  // Twice: the second time from the names already matched.
  for (const round of [1, 2]) for (const name of names) assert.equal(pictureFor(name), readingInOrder(name), `${name} (round ${round})`);
});


test("a picture chosen on the bar comes first for that name, whatever its capitals; the found one forgets it", () => {
  useChosen([]);
  assert.equal(choose("Quiet time", "reading"), true);
  assert.equal(pictureFor("quiet  TIME"), "reading");
  assert.deepEqual(chosenPictures(), [["quiet time", "reading"]]);
  assert.equal(choose("Quiet time", "reading"), false, "the same choice again changes nothing");
  // The picture its words find is no choice: the choice is forgotten.
  assert.equal(choose("Quiet time", "rest"), true);
  assert.equal(pictureFor("Quiet time"), "rest");
  assert.deepEqual(chosenPictures(), []);
  // At most MOST_CHOSEN are kept; the oldest goes first.
  for (let i = 0; i < MOST_CHOSEN + 2; i += 1) choose(`Name ${i}`, "boat");
  assert.equal(chosenPictures().length, MOST_CHOSEN);
  assert.equal(chosenPictures()[0][0], "name 2");
  useChosen([["walk the dog", "park"]]);
  assert.deepEqual(chosenPictures(), [["walk the dog", "park"]]);
  assert.equal(pictureFor("Walk the dog"), "park");
  useChosen([]);
});
