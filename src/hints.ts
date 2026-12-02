// The first launch's hint cards: one control each and what it does (or at every launch, with the Show tips setting
// on Always). They follow each other by themselves. A control used while a card shows moves on to the next card and
// does nothing else, so no card is skipped and nothing changes by accident; Back puts them away and stays in the app.
// They count as seen once the last card has shown or Back put them away: an app closed partway through shows them
// again next time.
import type { Button } from "./buttons.ts";
import { createTimer } from "./timer.ts";

/** A hint card: the button it is about (drawn by src/buttons.ts), the control, and what it does. */
export type Card = readonly [Button, string, string];

export const CARDS: readonly Card[] = [
  ["turn", "Turn the wheel", "to look ahead"],
  ["start", "Press Start", "for what's next"],
  // Says the plan OK switches to today: "weekday plan" on a day of the weekend plan (src/views.ts). Left out when one
  // plan serves every day, as OK then has nothing to switch to.
  ["ok", "Press OK", "weekend plan"],
  ["hold", "Hold OK", "new picture"],
  ["back", "Press Back", "to leave"],
];

/** How long each card stays when no control moves it on. */
export const CARD_MS = 2800;
/**
 * A wheel turn this soon after a card came up does not move it on: one turn of the wheel sends several steps, and the
 * rest of a turn that moved on one card must not skip the next.
 */
export const TURN_GUARD_MS = 600;

export interface Hints {
  /** The card showing, or null. */
  readonly card: Card | null;
  /** Shows the cards from the first. */
  start(): void;
  /** A control used while a card shows: the next card, or the end after the last. A turn too soon counts for nothing. */
  step(turn: boolean): void;
  /** Back: puts them away, and they count as seen. */
  end(): void;
  /** The app is leaving: stops the cards without counting them as seen. */
  stop(): void;
}

/**
 * `changed` runs whenever another card (or none) should be drawn; `done` when the cards have ended. `skip` says, as a
 * card comes up, whether to leave it out.
 */
export function createHints(changed: () => void, done: () => void, now: () => number = Date.now, skip: (card: Card) => boolean = () => false): Hints {
  const timer = createTimer();
  let at = -1;
  let shownAt = 0;

  const finish = (): void => {
    at = -1;
    timer.cancel();
    done();
  };

  const next = (): void => {
    let following = at + 1;
    while (following < CARDS.length && skip(CARDS[following])) following += 1;
    if (following < CARDS.length) {
      at = following;
      shownAt = now();
      timer.start(CARD_MS, next);
    } else {
      finish();
    }
    changed();
  };

  return {
    get card() {
      return at < 0 ? null : CARDS[at];
    },
    start() {
      at = -1;
      next();
    },
    step(turn) {
      if (at < 0) return;
      if (turn && now() - shownAt < TURN_GUARD_MS) return;
      next();
    },
    end() {
      if (at < 0) return;
      finish();
      changed();
    },
    stop() {
      at = -1;
      timer.cancel();
    },
  };
}
