// What both displays show for the state of the app: the board, a block looked at with the wheel, what's next, the move
// between them, a card, or a plan that could not be read. Pure: tests/layout.test.ts draws every case.
import type { Element } from "./bar.ts";
import { back, LINE_ROOM } from "./back.ts";
import type { Config } from "./config.ts";
import type { Block, Problem } from "./day.ts";
import { front, WHITE, type Front, type Sign } from "./front.ts";
import type { Card } from "./hints.ts";
import { PICTURES, type Picture } from "./pictures.ts";
import { entryAt, type Board, type PlanName, type Plans } from "./plan.ts";
import { textWidth } from "./widths.ts";
import { clock, clockLong, minutesOfDay, wait } from "./words.ts";

/** A short message on the front display: a picture or sign and two lines, the second in its own colour if given. */
export interface Note {
  readonly sign: Sign | Picture;
  readonly top: string;
  readonly bottom: string;
  readonly color?: string;
}

/** Every note the app shows. Each line fits the 54 px beside the picture without scrolling (tests/layout.test.ts). */
export const NOTES = {
  sample: { sign: "note", top: "Sample day", bottom: "Yours: web page" },
  broken: { sign: "warn", top: "Can't read day", bottom: "Fix in web page" },
  onePlan: { sign: "note", top: "Only one plan", bottom: "Add in web page" },
  /** OK would switch to a plan with nothing that could be read. */
  unreadable: (plan: PlanName): Note => ({ sign: "warn", top: plan === "weekend" ? "Weekend plan" : "Weekday plan", bottom: "Can't read it" }),
  unread: (count: number): Note => ({ sign: "warn", top: count === 1 ? "1 row not read" : `${count} rows not read`, bottom: "Fix in web page" }),
  /**
   * The OK button's plan for today: at once the block it makes the one happening now, its picture and name as on the
   * board, with the plan's name in white under it, so one press changes the front as it changes the back (whose title
   * says "today only"). The board takes over in its place, with the next block on the second line.
   */
  plan: (plan: PlanName, now: Block): Note => ({
    sign: now.picture,
    top: now.name,
    bottom: plan === "weekend" ? "Weekend plan" : "Weekday plan",
    color: WHITE,
  }),
} as const satisfies Record<string, Note | ((...args: never[]) => Note)>;

export type Mode =
  | { readonly kind: "board" }
  /** The wheel is on another block: the one that begins at `start` (an index would point elsewhere after midnight). */
  | { readonly kind: "peek"; readonly start: number }
  | { readonly kind: "next" }
  /**
   * A picture moving between the big place and the Next place: when a block begins, or for "next" (`preview`), and
   * `back` the way back from it.
   */
  | { readonly kind: "move"; readonly from: Picture; readonly to: Picture; readonly back: boolean; readonly preview: boolean }
  | { readonly kind: "note"; readonly note: Note }
  /**
   * Holding OK: a picture to choose for the block that begins at `start`, called `name`; `picture` is the one showing,
   * `matched` the one its words find. `then` is where Start/Pause and Back go: the board, or the look it came from.
   */
  | { readonly kind: "pick"; readonly start: number; readonly name: string; readonly picture: Picture; readonly matched: Picture; readonly then: Mode };

export interface Scene {
  /** False until the settings have arrived. */
  readonly loaded: boolean;
  readonly config: Config;
  readonly plans: Plans;
  /** Null when today's plan has nothing that could be read. */
  readonly board: Board | null;
  readonly mode: Mode;
  readonly hint: Card | null;
  /** The time now, ms since 1970, and the bar's zone offset in minutes. */
  readonly time: number;
  readonly zoneOffset: number;
  /** The bar's address on the home network, for where to type the day; null when not known. */
  readonly address: string | null;
  /** The front display drawn a pixel to the side (-1 left, 1 right) for a turn past the first or last block; 0 not. */
  readonly nudge: number;
}

/**
 * A hint card's second line. The OK card names the plan OK switches to today: the weekday plan on a day of the weekend
 * plan, the weekend plan otherwise (and before the day is known).
 */
export function cardBottom(scene: Scene, card: Card): string {
  if (card[0] !== "ok") return card[2];
  return scene.board !== null && scene.board.plan === "weekend" ? "weekday plan" : "weekend plan";
}

/** The front display. */
function frontOf(scene: Scene): Front {
  const { board, mode, config } = scene;
  if (scene.hint !== null) return { kind: "tip", button: scene.hint[0], top: scene.hint[1], bottom: cardBottom(scene, scene.hint) };
  if (!scene.loaded) return { kind: "loading" };
  if (mode.kind === "note") return { kind: "card", ...mode.note };
  if (mode.kind === "pick") return { kind: "pick", name: mode.name, picture: mode.picture };
  if (board === null) return { kind: "card", ...NOTES.broken };
  if (mode.kind === "move") return { kind: "move", from: mode.from, to: mode.to, back: mode.back, preview: mode.preview };
  const now = board.entries[board.nowIndex];
  const next = board.entries[board.nowIndex + 1];
  if (mode.kind === "next") {
    const when = board.untilNext < 60 ? `in ${wait(board.untilNext)}` : `at ${clock(next.block.minutes, config.hour24)}`;
    return { kind: "next", block: next.block, when };
  }
  const looked = mode.kind === "peek" ? entryAt(board, mode.start) : null;
  if (looked !== null && looked !== board.nowIndex) {
    const entry = board.entries[looked];
    const label = entry.day === "tomorrow" ? "Tomorrow" : entry.day === "yesterday" ? "Last night" : looked < board.nowIndex ? "Earlier" : "Later";
    return { kind: "peek", block: entry.block, label, time: clock(entry.block.minutes, config.hour24) };
  }
  const soon = config.headsUp > 0 && board.untilNext <= config.headsUp ? board.untilNext : null;
  return { kind: "now", now: now.block, next: next.block, time: clock(next.block.minutes, config.hour24), soon };
}

/** Every part of the plans in use that could not be read. */
export function problemsOf(plans: Plans): readonly Problem[] {
  return plans.weekend === plans.weekday ? plans.weekday.problems : [...plans.weekday.problems, ...plans.weekend.problems];
}

function titleOf(scene: Scene): string {
  const { board, plans } = scene;
  if (board === null || !plans.two) return plans.sample ? "SAMPLE DAY" : "TODAY'S PLAN";
  const name = board.plan === "weekend" ? "WEEKEND" : "WEEKDAY";
  // Short enough to leave room for the clock beside it (tests/layout.test.ts).
  if (board.overridden) return `${name}, TODAY ONLY`;
  return plans.sample ? `SAMPLE ${name}` : `${name} PLAN`;
}

/** The first part not read and why, cut short so the reason and the count of the others always show. */
export function problemLine(problems: readonly Problem[]): string {
  const why = `${problems[0].trouble}: `.toUpperCase();
  const more = problems.length > 1 ? ` +${problems.length - 1} MORE` : "";
  let text = problems[0].text.toUpperCase();
  const fits = (candidate: string): boolean => textWidth(`${why}${candidate}${more}`, "small") <= LINE_ROOM;
  if (!fits(text)) {
    while (text.length > 1 && !fits(`${text}..`)) text = text.slice(0, -1);
    text = `${text.trimEnd()}..`;
  }
  return `${why}${text}${more}`;
}

/** Choosing a picture: which of all the pictures shows, its name, and whether it is the one the block's words find. */
export function pickLine(picture: Picture, matched: Picture): string {
  const line = `${PICTURES.indexOf(picture) + 1} OF ${PICTURES.length}: ${picture.toUpperCase()}`;
  return picture === matched ? `${line}, FOUND BY NAME` : line;
}

/**
 * The line over the help: while choosing a picture, which one; else the first row not read and why; or, on the sample
 * days, where to set the day.
 */
function messageOf(scene: Scene): string | null {
  if (scene.mode.kind === "pick") return pickLine(scene.mode.picture, scene.mode.matched);
  const problems = problemsOf(scene.plans);
  if (problems.length > 0) return problemLine(problems);
  if (!scene.plans.sample) return null;
  return scene.address === null ? "Plan your day in the bar's web page" : `Plan your day at ${scene.address} > Apps`;
}

/** The last line of the how-to on a day that cannot be read: where to type it. */
export function whereOf(address: string | null): string {
  return address === null ? "In the bar's web page: Apps > Now & Next" : `At ${address} > Apps > Now & Next`;
}

/** The help while the hint cards show: every press moves on one card, Back puts them away. */
export const TIP_HELP = ["START: NEXT   OK: NEXT   TURN: NEXT", "BACK: END TIPS"] as const;
/** The help while choosing a picture: OK keeps it too, for a hand still on the wheel. */
export const PICK_HELP = ["START: KEEP   OK: KEEP   TURN: PICK", "BACK: AS IT WAS"] as const;
const PAIR_GAP = "   ";

/**
 * The two help lines at the foot of the back display: Start/Pause, OK and the wheel, then Back, each control that
 * does something on this screen. Away from now (a look with the wheel, what's next and the move up to it), Start/Pause
 * and Back both come back to now; on a note, the presses do what they do on the board and Back closes it. During a
 * move, a press does what it does where the move is going. OK is named only when there are two plans to switch
 * between, and Start/Pause and the wheel only when there is a day to show.
 */
export function helpOf(scene: Scene): readonly [string, string] {
  const { board, mode } = scene;
  if (scene.hint !== null) return TIP_HELP;
  if (!scene.loaded) return ["", ""];
  if (mode.kind === "pick") return PICK_HELP;
  const away = mode.kind === "peek" || mode.kind === "next" || (mode.kind === "move" && mode.preview && !mode.back);
  const pairs = board === null ? [] : [away ? "START: NOW" : "START: NEXT"];
  if (scene.plans.two) pairs.push("OK: PLAN");
  if (board !== null) pairs.push("TURN: LOOK");
  const back = mode.kind === "note" ? "BACK: CLOSE" : away ? "BACK: NOW" : "BACK: LEAVE";
  return [pairs.join(PAIR_GAP), back];
}

/** The entry the front display is about, for the back display to light. */
function focusOf(scene: Scene): number {
  const { board, mode } = scene;
  if (board === null) return 0;
  if (mode.kind === "peek" || mode.kind === "pick") return entryAt(board, mode.start) ?? board.nowIndex;
  if (mode.kind === "next" || (mode.kind === "move" && mode.preview && !mode.back)) return board.nowIndex + 1;
  return board.nowIndex;
}

/** Both displays, as one frame for the screen. */
export function frame(scene: Scene): Element[] {
  const backView = {
    title: scene.loaded ? titleOf(scene) : "NOW & NEXT",
    clock: scene.loaded ? clockLong(minutesOfDay(scene.time, scene.zoneOffset), scene.config.hour24) : "--:--",
    board: scene.board,
    loading: !scene.loaded,
    focus: focusOf(scene),
    hour24: scene.config.hour24,
    message: scene.loaded ? messageOf(scene) : null,
    help: helpOf(scene),
    where: whereOf(scene.address),
  };
  const shown = front(frontOf(scene));
  const nudged = scene.nudge === 0 ? shown : shown.map((e) => ({ ...e, x: (e.x ?? 0) + scene.nudge }) as Element);
  return [...nudged, ...back(backView, scene.time)];
}
