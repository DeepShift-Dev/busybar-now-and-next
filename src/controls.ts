// The rules of Now & Next's controls, as functions of the board and the mode: where the wheel goes, what Start/Pause
// does, which plan OK chooses, and where the picture picker opens and turns. src/main.ts carries them out (the
// drawing, the timers, the saving). No device calls: tests/controls.test.ts runs them on Node.
import { matchedPicture, PICTURES, type Picture } from "./pictures.ts";
import { entryAt, planFor, usualPlan, type Board, type Override, type PlanName, type Plans } from "./plan.ts";
import type { Mode } from "./views.ts";

/** The wheel: past the first or last block, a nudge that way; back at the block now, the board; else a look. */
export type Look = { readonly kind: "edge"; readonly side: -1 | 1 } | { readonly kind: "board" } | { readonly kind: "peek"; readonly start: number };

/** One block earlier (-1) or later (1) than the one shown: the one looked at, or the one now. */
export function look(board: Board, mode: Mode, delta: number): Look {
  const from = (mode.kind === "peek" ? entryAt(board, mode.start) : null) ?? board.nowIndex;
  const index = from + delta;
  if (index < 0 || index >= board.entries.length) return { kind: "edge", side: delta > 0 ? 1 : -1 };
  if (index === board.nowIndex) return { kind: "board" };
  return { kind: "peek", start: board.entries[index].start };
}

/** Start/Pause: from what's next, the move back; from a look, the board; otherwise the move up to what's next. */
export function whatsNext(mode: Mode): "back" | "board" | "up" {
  if (mode.kind === "next") return "back";
  if (mode.kind === "peek") return "board";
  return "up";
}

/** OK: there is no other plan, the other one has nothing readable, or today switches to it. */
export type Switch =
  | { readonly kind: "one plan" }
  | { readonly kind: "unreadable"; readonly plan: PlanName }
  | { readonly kind: "switch"; readonly plan: PlanName; readonly override: Override | null };

/**
 * OK on a local day: today only, the other plan (a school holiday on a weekday); OK again puts the usual one back, and
 * the override goes. It works on a day that cannot be read too, so a plan chosen by mistake can always be switched
 * back, and it never switches to a plan with nothing readable.
 */
export function switchPlan(day: number, plans: Plans, override: Override | null): Switch {
  if (!plans.two) return { kind: "one plan" };
  const plan = planFor(day, plans, override) === "weekend" ? "weekday" : "weekend";
  if (plans[plan].blocks.length === 0) return { kind: "unreadable", plan };
  return { kind: "switch", plan, override: plan === usualPlan(day, plans) ? null : { day, plan } };
}

/**
 * Holding OK: the picker on the block in the big place (the one looked at, what's next, or the one now), starting at
 * the picture it has. Start/Pause and Back go back to the look it came from, or to the board.
 */
export function picker(board: Board, mode: Mode): Mode {
  const index = mode.kind === "peek" ? (entryAt(board, mode.start) ?? board.nowIndex) : mode.kind === "next" ? board.nowIndex + 1 : board.nowIndex;
  const { block, start } = board.entries[index];
  const then: Mode = mode.kind === "peek" ? mode : { kind: "board" };
  return { kind: "pick", start, name: block.name, picture: block.picture, matched: matchedPicture(block.name), then };
}

/** The wheel in the picker: the next picture, or the one before, round and round all of them. */
export function turnPicture(picture: Picture, delta: number): Picture {
  return PICTURES[(PICTURES.indexOf(picture) + delta + PICTURES.length) % PICTURES.length];
}
