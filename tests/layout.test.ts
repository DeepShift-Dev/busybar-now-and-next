// Every frame the app can draw, checked before it reaches the bar: src/views.ts, src/front.ts, src/back.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Element } from "../src/bar.ts";
import { DEFAULTS, type Config } from "../src/config.ts";
import { CARDS } from "../src/hints.ts";
import { PICTURES } from "../src/pictures.ts";
import { boardAt, localDay, type Board, type Override, type Plans } from "../src/plan.ts";
import { choosePlans, SAMPLE_WEEKDAY, SAMPLE_WEEKEND } from "../src/samples.ts";
import { BUTTON_BLUE } from "../src/buttons.ts";
import { PICK_HINT, WHITE } from "../src/front.ts";
import { rows } from "./rows.ts";
import { BACK_WIDTH, HELP_Y, HOW_TO, LINE_ROOM } from "../src/back.ts";
import { cardBottom, frame, helpOf, NOTES, PICK_HELP, pickLine, problemLine, TIP_HELP, whereOf, type Mode, type Note, type Scene } from "../src/views.ts";
import { textWidth } from "../src/widths.ts";

const PT = 480;
const MINUTE = 60000;
/** Saturday 28 November 2026, midnight in the bar's zone. */
const SATURDAY = Date.parse("2026-11-28T00:00:00Z") + PT * MINUTE;
const FRONT_WIDTH = 72;
/** The emulator's address, and the longest an address can be. */
const ADDRESS = "192.168.1.100";
const LONGEST = "255.255.255.255";

const sample = choosePlans(SAMPLE_WEEKDAY, SAMPLE_WEEKEND, DEFAULTS.weekendDays);
const typed = choosePlans(
  rows("06:45 Wake up, 07:20 Breakfast, 07:45 Brush teeth, 08:00 School bus, 15:15 Snack, 15:45 Homework, 16:30 Football training, 18:00 Family dinner, 19:30 Bedtime story, 20:00 Lights out"),
  rows("08:00 Pancakes, 09:00 Grandma's house, 12:00 Lunch, 14:00 Music practice, 17:00 Screen time, 18:00 Dinner, 20:00 Bed"),
  DEFAULTS.weekendDays,
);

function scene(at: number, plans: Plans, mode: Mode = { kind: "board" }, config: Config = DEFAULTS, override: Override | null = null): Scene {
  return { loaded: true, config, plans, board: boardAt(at, PT, plans, override), mode, hint: null, time: at, zoneOffset: PT, address: ADDRESS, nudge: 0 };
}

test("before the settings arrive, the front display is dark: one black pixel, no empty picture frame or placeholder", () => {
  const front = frame({ ...scene(SATURDAY + 600 * MINUTE, sample), loaded: false }).filter((e) => e.display !== "back");
  assert.deepEqual(front, [{ id: "dark", type: "rectangle", x: 0, y: 0, width: 1, height: 1, fill: "solid", fill_colors: ["#000000FF"], border_width: 0, align: "top_left", z_index: 0 }]);
});

/** Every frame worth checking: each minute of two days on two plans, every look with the wheel, every card. */
function frames(): Element[][] {
  const out: Element[][] = [];
  const notes: Note[] = [
    NOTES.sample, NOTES.broken, NOTES.onePlan, NOTES.unread(1), NOTES.unread(12), NOTES.unreadable("weekend"),
    NOTES.unreadable("weekday"), NOTES.plan("weekend", { minutes: 570, name: "Park", picture: "park" }),
    NOTES.plan("weekday", { minutes: 720, name: "Lunch break with a long name", picture: "lunch" }),
  ];
  for (const plans of [sample, typed]) {
    for (let minute = 0; minute < 2 * 24 * 60; minute += 7) {
      for (const hour24 of [false, true]) {
        const at = SATURDAY + minute * MINUTE;
        // Every other step with today's plan switched by OK.
        const override: Override | null = minute % 14 === 0 ? { day: localDay(at, PT), plan: minute % 28 === 0 ? "weekend" : "weekday" } : null;
        const base = scene(at, plans, { kind: "board" }, { ...DEFAULTS, hour24 }, override);
        out.push(frame(base));
        const board = base.board as Board;
        out.push(frame({ ...base, mode: { kind: "next" } }));
        for (const entry of board.entries) out.push(frame({ ...base, mode: { kind: "peek", start: entry.start } }));
        // The heads-up at every minute it can show.
        for (const headsUp of [2, 10]) out.push(frame({ ...base, config: { ...base.config, headsUp } }));
        if (minute % 70 === 0) {
          for (const note of notes) out.push(frame({ ...base, mode: { kind: "note", note } }));
          out.push(frame({ ...base, mode: { kind: "move", from: "homework", to: "dinner", back: false, preview: true } }));
          out.push(frame({ ...base, mode: { kind: "move", from: "homework", to: "dinner", back: true, preview: true } }));
          out.push(frame({ ...base, mode: { kind: "move", from: "homework", to: "dinner", back: false, preview: false } }));
          for (const address of [null, LONGEST]) out.push(frame({ ...base, address }));
          // Choosing a picture for the block now, and for the last one: every picture, the one found by its name too.
          for (const entry of [board.entries[board.nowIndex], board.entries[board.entries.length - 1]]) {
            for (const picture of PICTURES) {
              const mode: Mode = { kind: "pick", start: entry.start, name: entry.block.name, picture, matched: entry.block.picture, then: { kind: "board" } };
              out.push(frame({ ...base, mode }));
            }
          }
        }
      }
    }
  }
  const base = scene(SATURDAY + 600 * MINUTE, sample);
  out.push(frame({ ...base, loaded: false }));
  for (const hint of CARDS) out.push(frame({ ...base, hint }));
  const broken = choosePlans(rows("Breakfast, School at noonish"), rows(""), DEFAULTS.weekendDays);
  out.push(frame(scene(SATURDAY + 600 * MINUTE, broken)));
  for (const address of [null, LONGEST]) out.push(frame({ ...scene(SATURDAY + 600 * MINUTE, broken), address }));
  out.push(frame({ ...scene(SATURDAY + 600 * MINUTE, broken), mode: { kind: "note", note: NOTES.broken } }));
  const brokenWeekend = choosePlans(rows("07:00 Wake up, 08:00 School"), rows("Lie in, Pancakes"), DEFAULTS.weekendDays);
  out.push(frame(scene(SATURDAY + 600 * MINUTE, brokenWeekend)));
  const unread = choosePlans(rows("07:00 Wake up, A very long part with no time at all, Brekfast, 25:00 Party"), rows("08:00 Park"), DEFAULTS.weekendDays);
  out.push(frame(scene(SATURDAY + 600 * MINUTE, unread)));
  return out;
}

const ALL = frames();

test("every frame has each id once, and each id keeps its type in every frame", () => {
  const types = new Map<string, string>();
  for (const elements of ALL) {
    const ids = new Set<string>();
    for (const element of elements) {
      assert.ok(!ids.has(element.id), `${element.id} twice in one frame`);
      ids.add(element.id);
      const before = types.get(element.id);
      assert.ok(before === undefined || before === element.type, `${element.id} is a ${before} and a ${element.type}`);
      types.set(element.id, element.type);
    }
  }
});

test("no frame sends more than the screen's limit at once, and each display gets something", () => {
  for (const elements of ALL) {
    assert.ok(elements.length <= 40, `${elements.length} elements`);
    assert.ok(elements.some((e) => e.display !== "back"), "nothing on the front");
    assert.ok(elements.some((e) => e.display === "back"), "nothing on the back");
  }
});

test("text stays inside its display, with a 1 px margin, unless it is given a width to scroll in", () => {
  for (const elements of ALL) {
    for (const e of elements) {
      if (e.type !== "text") continue;
      const right = e.display === "back" ? BACK_WIDTH : FRONT_WIDTH - 1;
      const font = e.font === "normal" || e.font === "bold" || e.font === "tiny" ? e.font : "small";
      const width = e.width ?? textWidth(e.text, font);
      const left = e.align === "top_right" ? (e.x ?? 0) - width : (e.x ?? 0);
      assert.ok(left >= 0 && left + width <= right, `"${e.text}" from ${left} to ${left + width}`);
    }
  }
});

test("the back display's title never reaches the clock", () => {
  const titles = ["SAMPLE DAY", "TODAY'S PLAN", "SAMPLE WEEKDAY", "SAMPLE WEEKEND", "WEEKDAY PLAN", "WEEKEND PLAN", "WEEKDAY, TODAY ONLY", "WEEKEND, TODAY ONLY", "NOW & NEXT"];
  const widest = Math.max(...["12:59 pm", "10:00 am", "23:59", "--:--"].map((clock) => textWidth(clock, "bold")));
  for (const title of titles) assert.ok(2 + textWidth(title, "small") + 4 <= BACK_WIDTH - 2 - widest, title);
  // And every title the app makes is one of them.
  for (const elements of ALL) {
    const title = elements.find((e) => e.id === "title");
    assert.ok(title?.type === "text" && titles.includes(title.text), title?.type === "text" ? title.text : "no title");
  }
});

test("the footer always keeps the reason and the count of the other rows not read", () => {
  const line = problemLine([{ text: "School at noonish and then some more", trouble: "no time" }, { text: "x", trouble: "same time" }]);
  assert.match(line, /^NO TIME: SCHOOL AT .*\.\. \+1 MORE$/);
  assert.ok(textWidth(line, "small") <= BACK_WIDTH - 4);
  assert.equal(problemLine([{ text: "Brekfast", trouble: "no time" }]), "NO TIME: BREKFAST");
});

test("in the heads-up the minutes left always show", () => {
  // 15:57 on the sample Saturday: Swimming now, Screen time (a long name) at 4:00.
  const elements = frame(scene(SATURDAY + (15 * 60 + 57) * MINUTE, sample));
  const time = elements.find((e) => e.id === "time");
  assert.equal(time?.type === "text" ? time.text : "", "3 min");
  const name = elements.find((e) => e.id === "nextword");
  assert.ok(name?.type === "text" && name.width !== undefined, "the long name scrolls in the room left");
});

test("cards, notes and labels never need to scroll", () => {
  for (const elements of ALL) {
    for (const e of elements) {
      if (e.type === "text" && e.display !== "back" && e.id === "label") assert.equal(e.width, undefined, e.text);
      if (e.type === "text" && e.display !== "back" && e.id === "time") assert.equal(textWidth(e.text, "small") <= (e.width ?? 99), true, e.text);
    }
  }
  const front = (s: Scene): Element[] => frame(s).filter((e) => e.display !== "back");
  const base = scene(SATURDAY + 600 * MINUTE, sample);
  for (const hint of CARDS) for (const e of front({ ...base, hint })) if (e.type === "text") assert.equal(e.width, undefined, e.text);
});

test("the board shows now and next, with the next block's time", () => {
  // Saturday 15:40 on the sample weekend: swimming now, screen time at 4:00.
  const elements = frame(scene(SATURDAY + (15 * 60 + 40) * MINUTE, sample));
  const text = (id: string): string | undefined => {
    const e = elements.find((x) => x.id === id);
    return e?.type === "text" ? e.text : undefined;
  };
  assert.equal(text("word"), "Swimming");
  assert.equal(text("nextword"), "Screen time");
  const pic = elements.find((e) => e.id === "pic");
  assert.equal(pic?.type === "image" ? pic.path : "", "images/swim.png");
  // "Screen time" leaves no room for the time beside it; it is on the back display.
  assert.equal(text("time"), undefined);
  const lunch = frame(scene(SATURDAY + 11 * 60 * MINUTE, sample));
  const time = lunch.find((e) => e.id === "time");
  assert.equal(time?.type === "text" ? time.text : "", "12:00");
});

test("every picture's files are named as the elements name them", () => {
  for (const name of PICTURES) assert.match(name, /^[a-z]+$/);
});

const text = (elements: Element[], id: string): string | undefined => {
  const e = elements.find((x) => x.id === id);
  return e?.type === "text" ? e.text : undefined;
};

test("the help lines: Start/Pause, OK, the wheel, then Back, as CONTROL: ACTION pairs, in the small font", () => {
  const pair = "(START|OK|TURN|BACK): [A-Z ]+?";
  const format = new RegExp(`^${pair}(   ${pair})*$`);
  const order = ["START", "OK", "TURN"];
  for (const elements of ALL) {
    const lines = [text(elements, "help0"), text(elements, "help1")];
    // Before the settings arrive there is no help; after, Back is always named, alone on the second line.
    if (lines[1] === undefined) {
      assert.equal(lines[0], undefined);
      continue;
    }
    assert.match(lines[1], /^BACK: (LEAVE|NOW|CLOSE|END TIPS|AS IT WAS)$/);
    if (lines[0] === undefined) continue;
    assert.match(lines[0], format);
    const controls = lines[0].split("   ").map((p) => p.split(":")[0]);
    assert.deepEqual(controls, order.filter((c) => controls.includes(c)), lines[0]);
    for (const e of elements) if (e.id.startsWith("help")) assert.equal(e.type === "text" && e.font, "small");
  }
});

test("what each screen's help lines say", () => {
  const base = scene(SATURDAY + 600 * MINUTE, sample);
  const board = ["START: NEXT   OK: PLAN   TURN: LOOK", "BACK: LEAVE"];
  const away = ["START: NOW   OK: PLAN   TURN: LOOK", "BACK: NOW"];
  assert.deepEqual(helpOf(base), board);
  assert.deepEqual(helpOf({ ...base, mode: { kind: "peek", start: (base.board as Board).entries[0].start } }), away);
  assert.deepEqual(helpOf({ ...base, mode: { kind: "next" } }), away);
  // During a move, a press does what it does where the move is going.
  assert.deepEqual(helpOf({ ...base, mode: { kind: "move", from: "homework", to: "dinner", back: false, preview: true } }), away);
  assert.deepEqual(helpOf({ ...base, mode: { kind: "move", from: "homework", to: "dinner", back: true, preview: true } }), board);
  assert.deepEqual(helpOf({ ...base, mode: { kind: "move", from: "homework", to: "dinner", back: false, preview: false } }), board);
  assert.deepEqual(helpOf({ ...base, mode: { kind: "note", note: NOTES.sample } }), [board[0], "BACK: CLOSE"]);
  assert.deepEqual(helpOf({ ...base, hint: CARDS[0] }), TIP_HELP);
  const entry = (base.board as Board).entries[0];
  assert.deepEqual(helpOf({ ...base, mode: { kind: "pick", start: entry.start, name: "Bath", picture: "bath", matched: "bath", then: { kind: "board" } } }), PICK_HELP);
  assert.deepEqual(helpOf({ ...base, loaded: false }), ["", ""]);
  // One plan: OK has no other plan to switch to.
  const one = choosePlans(rows("07:00 Wake up, 08:00 School, 15:30 Snack"), rows(""), DEFAULTS.weekendDays);
  assert.deepEqual(helpOf(scene(SATURDAY + 600 * MINUTE, one)), ["START: NEXT   TURN: LOOK", "BACK: LEAVE"]);
  // A day that cannot be read: only OK (to the other plan) and Back do anything.
  const broken = choosePlans(rows("07:00 Wake up, 08:00 School"), rows("Lie in, Pancakes"), DEFAULTS.weekendDays);
  assert.deepEqual(helpOf(scene(SATURDAY + 600 * MINUTE, broken)), ["OK: PLAN", "BACK: LEAVE"]);
  assert.deepEqual(helpOf(scene(SATURDAY + 600 * MINUTE, choosePlans(rows("Breakfast"), rows(""), DEFAULTS.weekendDays))), ["", "BACK: LEAVE"]);
});

test("the sample days say where to plan the day, with the bar's own address", () => {
  const at = SATURDAY + 600 * MINUTE;
  assert.equal(text(frame(scene(at, sample)), "message"), `Plan your day at ${ADDRESS} > Apps`);
  assert.equal(text(frame({ ...scene(at, sample), address: null }), "message"), "Plan your day in the bar's web page");
  // Once a day is the family's own the line goes, and the list has its third row back.
  const own = frame(scene(at, typed));
  assert.equal(text(own, "message"), undefined);
  assert.ok(own.some((e) => e.id === "row2n"));
  assert.ok(!frame(scene(at, sample)).some((e) => e.id === "row2n"));
  // A day that cannot be read names the address as the last line of the how-to.
  const broken = choosePlans(rows("Breakfast, School at noonish"), rows(""), DEFAULTS.weekendDays);
  assert.equal(text(frame(scene(at, broken)), `howto${HOW_TO.length}`), `At ${ADDRESS} > Apps > Now & Next`);
  for (const address of [null, ADDRESS, LONGEST]) {
    assert.ok(textWidth(whereOf(address), "small") <= LINE_ROOM, whereOf(address));
    assert.ok(textWidth(text(frame({ ...scene(at, sample), address }), "message") ?? "", "small") <= LINE_ROOM);
  }
});

test("on the back display the rows, the message and the help lines never touch", () => {
  for (const elements of ALL) {
    for (const e of elements) {
      if (e.display !== "back") continue;
      // A lit or outlined row ends above the first help line's capitals (they start a row below its top).
      if (e.type === "rectangle") assert.ok((e.y ?? 0) + (e.height ?? 0) <= HELP_Y[0], `${e.id} reaches ${(e.y ?? 0) + (e.height ?? 0)}`);
    }
    const message = elements.find((e) => e.id === "message");
    // Over a message the list has two rows: the third would run into it; never a fourth.
    if (message !== undefined) assert.ok(!elements.some((e) => e.id === "row2bg" || e.id === "row2t"));
    assert.ok(!elements.some((e) => e.id === "row3t"));
    // No text on the back display is in the tiny font, and the message's capitals end above the first help line's.
    assert.ok(!elements.some((e) => e.display === "back" && e.type === "text" && e.font === "tiny"));
    if (message !== undefined) assert.ok((message.y ?? 0) + 7 < HELP_Y[0] + 2);
  }
});

test("a turn past the first or last block nudges the whole front display a pixel, and only it", () => {
  const base = scene(SATURDAY + 600 * MINUTE, sample);
  const still = frame(base);
  for (const nudge of [-1, 1]) {
    const moved = frame({ ...base, nudge });
    assert.equal(moved.length, still.length);
    moved.forEach((e, i) => assert.equal(e.x ?? 0, (still[i].x ?? 0) + (e.display === "back" ? 0 : nudge), e.id));
  }
});

test("the OK card names the plan OK switches to today", () => {
  const ok = CARDS.find((card) => card[0] === "ok");
  assert.ok(ok);
  // Saturday: the weekend plan runs, so OK goes to the weekday plan; on Monday the other way round.
  const saturday = scene(SATURDAY + 600 * MINUTE, sample);
  const monday = scene(SATURDAY + (2 * 24 * 60 + 600) * MINUTE, sample);
  assert.equal(cardBottom(saturday, ok), "weekday plan");
  assert.equal(cardBottom(monday, ok), "weekend plan");
  // Today switched to the weekend plan by OK: the card says OK goes back to the weekday plan.
  const switched = scene(SATURDAY + (2 * 24 * 60 + 600) * MINUTE, sample, { kind: "board" }, DEFAULTS, { day: localDay(SATURDAY + 2 * 24 * 60 * MINUTE, PT), plan: "weekend" });
  assert.equal(cardBottom(switched, ok), "weekday plan");
  assert.equal(text(frame({ ...monday, hint: ok }), "label"), "weekend plan");
  for (const card of CARDS) if (card[0] !== "ok") assert.equal(cardBottom(monday, card), card[2]);
});

test("choosing a picture: the picture, the block's name, Start in blue, and which picture on the back", () => {
  const base = scene(SATURDAY + 600 * MINUTE, sample);
  const entry = (base.board as Board).entries[(base.board as Board).nowIndex];
  const mode: Mode = { kind: "pick", start: entry.start, name: entry.block.name, picture: "swim", matched: entry.block.picture, then: { kind: "board" } };
  const elements = frame({ ...base, mode });
  const pic = elements.find((e) => e.id === "pic");
  assert.equal(pic?.type === "image" ? pic.path : "", "images/swim.png");
  assert.equal(text(elements, "word"), entry.block.name);
  const hint = elements.filter((e) => e.type === "text" && (e.id === "label" || e.id.startsWith("label_")) && e.display !== "back");
  assert.deepEqual(hint.map((e) => (e.type === "text" ? [e.text, e.color] : [])), [["Start", BUTTON_BLUE], [": keep", "#FFFFFFB0"]]);
  assert.equal(PICK_HINT, "Start: keep");
  assert.ok(textWidth(PICK_HINT, "small") <= 54);
  assert.equal(text(elements, "message"), `${PICTURES.indexOf("swim") + 1} OF ${PICTURES.length}: SWIM`);
  // The picture its name finds says so; every picture's line fits the back display.
  assert.match(pickLine(entry.block.picture, entry.block.picture), /, FOUND BY NAME$/);
  for (const picture of PICTURES) assert.ok(textWidth(pickLine(picture, picture), "small") <= LINE_ROOM, pickLine(picture, picture));
  // The block being changed is the one lit or outlined on the back.
  assert.ok(elements.some((e) => e.id.endsWith("bg") && e.display === "back"));
});

test("one OK press: the card shows the new plan's block now at once, and the board follows with only line 2 changing", () => {
  // Monday 16:20: the weekday plan has Homework now; OK switches today to the weekend plan, where Screen time runs.
  const at = SATURDAY + (2 * 24 * 60 + 16 * 60 + 20) * MINUTE;
  const switched: Override = { day: localDay(at, PT), plan: "weekend" };
  const board = boardAt(at, PT, sample, switched) as Board;
  const now = board.entries[board.nowIndex].block;
  assert.equal(now.name, "Screen time");
  const card = frame({ ...scene(at, sample, { kind: "board" }, DEFAULTS, switched), mode: { kind: "note", note: NOTES.plan("weekend", now) } });
  const after = frame(scene(at, sample, { kind: "board" }, DEFAULTS, switched));
  const pic = (elements: Element[]) => elements.find((e) => e.id === "pic");
  assert.deepEqual(pic(card), pic(after), "the same picture, so the board takes over without it changing");
  assert.equal(text(card, "word"), "Screen time");
  assert.equal(text(after, "word"), "Screen time");
  const label = card.find((e) => e.id === "label");
  assert.ok(label?.type === "text" && label.text === "Weekend plan" && label.color === WHITE);
  // No front text but a control's name is blue (src/buttons.ts).
  for (const elements of ALL) {
    for (const e of elements) if (e.type === "text" && e.display !== "back" && e.color === BUTTON_BLUE) assert.match(e.text, /^(Hold Start|Hold OK|Start\/Pause|Start|OK|Back|Turn)$/);
  }
  // The back says the plan is for today only, from the same press.
  assert.equal(text(card, "title"), "WEEKEND, TODAY ONLY");
  assert.equal(text(frame(scene(at, typed, { kind: "board" }, DEFAULTS, switched)), "title"), "WEEKEND, TODAY ONLY");
  assert.equal(NOTES.plan("weekday", now).bottom, "Weekday plan");
});
