// The hint cards: src/hints.ts. Each control moves on one card and does nothing else; Back puts them away; they count
// as seen only once the last card has shown or Back put them away.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CARDS, createHints, TURN_GUARD_MS } from "../src/hints.ts";

function setup() {
  let clock = 1000;
  const log = { changed: 0, done: 0 };
  const hints = createHints(
    () => (log.changed += 1),
    () => (log.done += 1),
    () => clock,
  );
  return { hints, log, wait: (ms: number) => (clock += ms) };
}

test("each press moves on one card, and the last press ends them as seen", () => {
  const { hints, log } = setup();
  hints.start();
  assert.equal(hints.card, CARDS[0]);
  for (let i = 1; i < CARDS.length; i += 1) {
    hints.step(false);
    assert.equal(hints.card, CARDS[i]);
    assert.equal(log.done, 0);
  }
  hints.step(false);
  assert.equal(hints.card, null);
  assert.equal(log.done, 1);
  // Nothing more happens once they are over.
  hints.step(false);
  hints.end();
  assert.equal(log.done, 1);
  hints.stop();
});

test("a turn counts once in its first moments on a card", () => {
  const { hints, wait } = setup();
  hints.start();
  wait(TURN_GUARD_MS + 1);
  hints.step(true);
  assert.equal(hints.card, CARDS[1]);
  // The rest of the same turn arrives at once: it skips nothing.
  hints.step(true);
  wait(TURN_GUARD_MS - 100);
  hints.step(true);
  assert.equal(hints.card, CARDS[1]);
  wait(101);
  hints.step(true);
  assert.equal(hints.card, CARDS[2]);
  // A button is never held back.
  hints.step(false);
  assert.equal(hints.card, CARDS[3]);
  hints.stop();
});

test("Back puts them away as seen; leaving mid-cards does not count them as seen", () => {
  const first = setup();
  first.hints.start();
  first.hints.step(false);
  const before = first.log.changed;
  first.hints.end();
  assert.equal(first.hints.card, null);
  assert.equal(first.log.done, 1);
  assert.equal(first.log.changed, before + 1);

  const second = setup();
  second.hints.start();
  second.hints.stop();
  assert.equal(second.hints.card, null);
  assert.equal(second.log.done, 0);
});

test("a card can be left out: the OK card while one plan serves every day", () => {
  let clock = 1000;
  let onePlan = true;
  const hints = createHints(() => undefined, () => undefined, () => clock, (card) => card[0] === "ok" && onePlan);
  hints.start();
  const seen = [hints.card?.[0]];
  for (let i = 0; i < CARDS.length; i += 1) {
    clock += TURN_GUARD_MS;
    hints.step(false);
    if (hints.card !== null) seen.push(hints.card[0]);
  }
  assert.deepEqual(seen, ["turn", "start", "hold", "back"]);
  onePlan = false;
  hints.start();
  hints.step(false);
  hints.step(false);
  assert.equal(hints.card?.[0], "ok");
  hints.stop();
});
