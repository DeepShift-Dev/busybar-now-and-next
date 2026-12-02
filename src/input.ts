// What a control means. Pure, so the rules can be tested away from the bar.

/** The wheel turned (+1 clockwise: later); Start/Pause, OK or Back pressed; or OK held down (a new picture). */
export type Intent =
  | { readonly kind: "turn"; readonly delta: number }
  | { readonly kind: "start" }
  | { readonly kind: "ok" }
  | { readonly kind: "hold" }
  | { readonly kind: "back" };

/** The part of a BUSY Bar input event the app reads. */
export interface InputEvent {
  readonly key: "encoder" | "ok" | "start" | "back";
  readonly action: string;
  readonly delta?: number;
}

/**
 * How many repeats of a held OK make a hold: the bar sends long at 0.3 s and a repeat every 0.15 s after it, so four
 * come at about 0.9 s. A hold is deliberate: a slow press, a child's or one in the dark, is still a press.
 */
export const HOLD_REPEATS = 4;

/**
 * Reads the bar's input events. A button sends press, then short, then release; held past 0.3 s, it sends long
 * instead of short, then repeat again and again. Start/Pause and Back count once at short or long, so a slow press is
 * never lost. OK counts at short; held, it waits: let go before the hold, it is a press after all, at the release;
 * held on, it is a hold, and its release counts for nothing. Press, repeat and release count for nothing otherwise, so
 * a release never moves on a card that has just appeared.
 */
export function createDecoder(): (event: InputEvent) => Intent | null {
  /** Repeats of the OK being held, from its long; -1 while OK is not held, and once its hold has counted. */
  let repeats = -1;
  return (event) => {
    if (event.key === "encoder") return event.delta === undefined || event.delta === 0 ? null : { kind: "turn", delta: event.delta > 0 ? 1 : -1 };
    if (event.key === "ok") {
      switch (event.action) {
        case "short":
          repeats = -1;
          return { kind: "ok" };
        case "long":
          repeats = 0;
          return null;
        case "repeat":
          if (repeats < 0) return null;
          repeats += 1;
          if (repeats < HOLD_REPEATS) return null;
          repeats = -1;
          return { kind: "hold" };
        case "release": {
          const pressed = repeats >= 0;
          repeats = -1;
          return pressed ? { kind: "ok" } : null;
        }
        default:
          return null;
      }
    }
    if (event.action !== "short" && event.action !== "long") return null;
    return { kind: event.key };
  };
}
