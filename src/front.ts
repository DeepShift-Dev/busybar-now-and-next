// The front display, for the room: the block happening now as a big picture and its name, and under the name the
// block that comes next as a small picture, its name and its time. Pure: tests/layout.test.ts checks every layout.
//
//   +--------+ Homework
//   |  now   | [next] Dinner   6:00
//   +--------+
import type { Element } from "./bar.ts";
import { buttonLine, buttonPicture, type Button } from "./buttons.ts";
import type { Block } from "./day.ts";
import type { Picture } from "./pictures.ts";
import { textWidth } from "./widths.ts";

/**
 * Names and the labels that say what is shown ("Later", "Next", the plan OK chose). Not blue: on the front display
 * blue is kept for the names of the controls (src/buttons.ts).
 */
export const WHITE = "#FFFFFFFF";
/** The next block's name: quieter than now. */
const NEXT = "#A9B4C8FF";
/** Times and other details. */
const DETAIL = "#7C8596FF";
/** A hint card's second line: the soft grey every app's cards use. */
const SOFT = "#FFFFFFB0";
/** The heads-up: the next block is about to begin. */
const SOON = "#FFB52EFF";

/** The big picture's place, and the column of text beside it: x 17 to 70, a 2 px gap after the picture. */
const PICTURE_X = 1;
const PICTURE_Y = 1;
const TEXT_X = 17;
const TEXT_END = 71;
/** Small capitals are drawn 2 px below y: the two lines' capitals sit on rows 1 to 5 and 9 to 13. */
const LINE_1 = -1;
const LINE_2 = 7;
/**
 * A hint card: the button's picture in the 12x16 corner, the words from x 15 to 70, the second line aligned to its
 * bottom at y 17.
 */
const TIP_X = 15;
export const TIP_ROOM = TEXT_END - TIP_X;
const TIP_BOTTOM_Y = 17;
/** The next block's small picture, and its name after it. */
const NEXT_PICTURE_Y = 8;
const NEXT_TEXT_X = 26;
/** Space between a name and the time after it. */
const GAP = 3;
/** Text too long for its room scrolls by, slowly: pixels a minute. */
const SCROLL_RATE = 420;

/** The picker's hint, under the block's name. */
export const PICK_HINT = "Start: keep";

/** The animation canvas (tools/make_art.py): 32x14, placed so a picture at its (1, 0) is at the big picture's place. */
const MOVE_X = 0;
const MOVE_Y = 1;

// An element's id keeps its type for as long as it is on the display: the bar refuses to draw a rectangle where an
// image of the same id was. So every id below has one type in every view (tests/layout.test.ts checks it).

/** The warning sign of a day that cannot be read, drawn by tools/make_art.py. */
export type Sign = "warn";
const SIGN_SIZE: Record<Sign, readonly [number, number]> = { warn: [14, 14] };

export type Front =
  /**
   * Before the settings have arrived: dark. Only at a launch with no copy of the settings kept (the first after an
   * install or an update), for the moment the bar takes to give them.
   */
  | { readonly kind: "loading" }
  /** The board. `soon`: minutes left in the heads-up before the next block, or null. */
  | { readonly kind: "now"; readonly now: Block; readonly next: Block; readonly time: string; readonly soon: number | null }
  /** Looking at another block with the wheel: "Later 6:00". */
  | { readonly kind: "peek"; readonly block: Block; readonly label: string; readonly time: string }
  /** Start/Pause: what comes next, and how long until it: "Next in 25 min". */
  | { readonly kind: "next"; readonly block: Block; readonly when: string }
  /**
   * The next block's picture moving up to the big place, and the one now moving out; `back` plays it in reverse.
   * `preview`: for what's next, not a block that has begun.
   */
  | { readonly kind: "move"; readonly from: Picture; readonly to: Picture; readonly back: boolean; readonly preview: boolean }
  /** A hint card: the button it is about, the control, and what it does. */
  | { readonly kind: "tip"; readonly button: Button; readonly top: string; readonly bottom: string }
  /** Holding OK: a block's name with a picture to choose for it, turned through with the wheel. */
  | { readonly kind: "pick"; readonly name: string; readonly picture: Picture }
  /** A card: a picture or sign, and two short lines. */
  | { readonly kind: "card"; readonly sign: Sign | Picture; readonly top: string; readonly bottom: string; readonly color?: string };

function text(id: string, value: string, x: number, y: number, color: string, room: number, align: "top_left" | "bottom_left" = "top_left"): Element {
  const element: Element = { id, type: "text", text: value, font: "small", color, x, y, align, z_index: 2 };
  if (textWidth(value, "small") <= room) return element;
  return { ...element, width: room, scroll_rate: SCROLL_RATE, scroll_start_delay: 2000, scroll_repeat_delay: 3000 };
}

function picture(id: string, name: Picture): Element {
  return { id, type: "image", path: `images/${name}.png`, x: PICTURE_X, y: PICTURE_Y, align: "top_left", z_index: 1 };
}

function sign(name: Sign | Picture): Element {
  if (!(name in SIGN_SIZE)) return picture("pic", name as Picture);
  const [width, height] = SIGN_SIZE[name as Sign];
  // Centred in the big picture's place.
  const x = PICTURE_X + Math.floor((14 - width) / 2);
  const y = Math.floor((16 - height) / 2);
  return { id: "pic", type: "image", path: `images/sign_${name}.png`, x, y, align: "top_left", z_index: 1 };
}

/** Line 2's label and a time after it, when both fit. */
function labelled(label: string, color: string, detail: string, detailColor: string): Element[] {
  const room = TEXT_END - TEXT_X;
  const out = [text("label", label, TEXT_X, LINE_2, color, room)];
  const x = TEXT_X + textWidth(label, "small") + GAP;
  if (x + textWidth(detail, "small") <= TEXT_END) out.push(text("time", detail, x, LINE_2, detailColor, room));
  return out;
}

/**
 * The board: now, and the next block. Its time shows when the name leaves room for it (it is always on the back
 * display). In the heads-up the minutes left always show, in amber, and a name too long for the room left scrolls.
 */
function board(now: Block, next: Block, time: string, soon: number | null): Element[] {
  const room = TEXT_END - NEXT_TEXT_X;
  const out: Element[] = [
    picture("pic", now.picture),
    text("word", now.name, TEXT_X, LINE_1, WHITE, TEXT_END - TEXT_X),
    { id: "nextpic", type: "image", path: `images/${next.picture}_next.png`, x: TEXT_X, y: NEXT_PICTURE_Y, align: "top_left", z_index: 1 },
  ];
  const when = soon === null ? time : `${soon} min`;
  const whenWidth = textWidth(when, "small");
  const nameRoom = room - GAP - whenWidth;
  if (soon !== null || textWidth(next.name, "small") <= nameRoom) {
    out.push(text("nextword", next.name, NEXT_TEXT_X, LINE_2, soon === null ? NEXT : SOON, nameRoom));
    out.push(text("time", when, TEXT_END - whenWidth, LINE_2, soon === null ? DETAIL : SOON, whenWidth));
  } else {
    out.push(text("nextword", next.name, NEXT_TEXT_X, LINE_2, NEXT, room));
  }
  return out;
}

export function front(view: Front): Element[] {
  const room = TEXT_END - TEXT_X;
  switch (view.kind) {
    case "loading":
      // One black pixel: an empty display would show the bar's bright "Loading..." screen instead of darkness.
      return [{ id: "dark", type: "rectangle", x: 0, y: 0, width: 1, height: 1, fill: "solid", fill_colors: ["#000000FF"], border_width: 0, align: "top_left", z_index: 0 }];
    case "now":
      return board(view.now, view.next, view.time, view.soon);
    case "peek":
      return [picture("pic", view.block.picture), text("word", view.block.name, TEXT_X, LINE_1, WHITE, room), ...labelled(view.label, WHITE, view.time, DETAIL)];
    case "next":
      return [picture("pic", view.block.picture), text("word", view.block.name, TEXT_X, LINE_1, WHITE, room), ...labelled("Next", WHITE, view.when, WHITE)];
    case "move": {
      // Fresh ids for each kind of move: a play-once animation that has ended does not start again under the same id,
      // and a move cut short by a press may be followed at once by another kind.
      const [leave, arrive] = view.back ? ["back_a", "back_b"] : view.preview ? ["next_a", "next_b"] : ["move_a", "move_b"];
      const anim = (id: string, name: Picture, section: string): Element => ({
        id, type: "animation", path: `animations/${name}.anim`, section, loop: false, x: MOVE_X, y: MOVE_Y, align: "top_left", z_index: 3,
      });
      return view.back
        ? [anim(leave, view.to, "unarrive"), anim(arrive, view.from, "unleave")]
        : [anim(leave, view.from, "leave"), anim(arrive, view.to, "arrive")];
    }
    case "tip":
      // The control's name in button blue (tests/tips.test.ts checks that every line fits its room whole).
      return [buttonPicture(view.button), ...buttonLine("word", view.top, WHITE, TIP_X, LINE_1, "top_left"), ...buttonLine("label", view.bottom, SOFT, TIP_X, TIP_BOTTOM_Y, "bottom_left")];
    case "pick":
      // The control's name in button blue (tests/layout.test.ts checks the line).
      return [picture("pic", view.picture), text("word", view.name, TEXT_X, LINE_1, WHITE, room), ...buttonLine("label", PICK_HINT, SOFT, TEXT_X, LINE_2, "top_left")];
    case "card":
      return [sign(view.sign), text("word", view.top, TEXT_X, LINE_1, WHITE, room), text("label", view.bottom, TEXT_X, LINE_2, view.color ?? DETAIL, room)];
  }
}

/** How long the move takes: the frames of an arrive section in tools/make_art.py at 25 a second, and a little more. */
export const MOVE_MS = 640;
