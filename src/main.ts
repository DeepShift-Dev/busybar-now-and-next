// Now & Next: the family's day on the BUSY Bar. The front display shows the block happening now as a picture and a
// word, and the block that comes next with its time; the back display shows the whole day. The day is set once in the
// bar's web page.
//
//   Start/Pause: what's next   OK: the other plan for today   wheel: look at earlier and later blocks   Back: now, leave
//   Hold OK: choose another picture for the block shown
//
// This file holds the state of the app, what each control does to it, and when to draw. The rules it asks (where the
// day stands, what each display shows, the picture for a word, what a control means) are modules of their own, with
// no device calls, tested on Node.
import manifest from "./appmeta/manifest.json";
import { displaysOf, readAddress, readSettings, readTime } from "./bar.ts";
import { DEFAULTS, watchConfig, type Config } from "./config.ts";
import { MOVE_MS } from "./front.ts";
import { createHints } from "./hints.ts";
import { look, picker, switchPlan, turnPicture, whatsNext } from "./controls.ts";
import { createDecoder, type Intent } from "./input.ts";
import { choose, chosenPictures, useChosen, type Picture } from "./pictures.ts";
import { boardAt, entryAt, localDay, sameNow, type Board, type Override, type Plans } from "./plan.ts";
import { choosePlans } from "./samples.ts";
import { createScreen } from "./screen.ts";
import { createPlayer } from "./sound.ts";
import { hintsSeen, keepSettings, loadChosen, loadKeptSettings, loadOverride, markHintsSeen, saveChosen, saveOverride } from "./store.ts";
import { createTimer } from "./timer.ts";
import { frame, NOTES, problemsOf, type Mode, type Note } from "./views.ts";
import { createZone } from "./zone.ts";

const APP = manifest.id;
const MINUTE = 60 * 1000;
/** The minute's tick comes this long after the minute begins: safely past the start of a block. */
const TICK_LATE_MS = 250;
/** A new block gets its move and chime only when it began this recently: not after a jump in time or a restart. */
const FRESH_MS = 2 * MINUTE;
/** How long a look at another block, what's next, and a note stay before the board comes back. */
const PEEK_MS = 8000;
const NEXT_MS = 6000;
const NOTE_MS = 3500;
/** How long the picture picker waits for a control before it leaves the picture as it was. */
const PICK_MS = 30000;
/** A turn past the first or last block nudges the front display a pixel that way for this long. */
const NUDGE_MS = 180;
/** How often the bar is asked for its zone offset, in minutes: it changes with daylight saving. */
const ZONE_EVERY = 15;

const BOARD: Mode = { kind: "board" };
/**
 * The plans until the settings arrive (at once from the copy kept at the last launch, or from the bar): nothing.
 * Nothing shows a plan before then, and reading the sample days takes the bar a moment that would hold up the hint
 * cards at a first launch.
 */
const NOTHING_YET: Plans = { weekday: { blocks: [], problems: [] }, weekend: { blocks: [], problems: [] }, sample: false, two: false, weekendDays: [] };
const NEXT: Mode = { kind: "next" };

function main(): void {
  const report = (err: unknown): void => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
  const screen = createScreen(displaysOf(APP), report);
  const zone = createZone(readTime);
  const player = createPlayer(APP, () => config.sounds, report);
  const tick = createTimer();
  const modeTimer = createTimer();
  const nudgeTimer = createTimer();

  let config: Config = DEFAULTS;
  let plans: Plans = NOTHING_YET;
  let override: Override | null = loadOverride();
  // The pictures chosen on the bar by holding OK, kept by src/pictures.ts.
  useChosen(loadChosen());
  let board: Board | null = null;
  let mode: Mode = BOARD;
  /** False until the settings have arrived: until then the front display stays dark. */
  let loaded = false;
  let stopped = false;
  let ticks = 0;
  /** The start of the block whose heads-up has chimed, so it chimes once. */
  let chimedFor = 0;
  /** The bar's address on the home network, for where to type the day; read once at the start. */
  let address: string | null = null;
  /** -1 or 1 while the front display is nudged at the first or last block; 0 otherwise. */
  let nudge = 0;
  /** Whether a control has been used, and whether the hint cards have begun, since the app started. */
  let pressed = false;
  let tipsBegun = false;

  const draw = (): void => {
    if (stopped) return;
    screen.show(frame({ loaded, config, plans, board, mode, hint: hints.card, time: Date.now(), zoneOffset: zone.offset, address, nudge }));
  };

  /** Shows a mode; after `ms`, `then` (the board, unless given). Every change of mode goes through here. */
  const show = (next: Mode, ms = 0, then: () => void = toBoard): void => {
    mode = next;
    // A nudge ends with the screen it was on: an animation moved by it would start again when it moved back.
    nudge = 0;
    nudgeTimer.cancel();
    if (ms > 0) modeTimer.start(ms, then);
    else modeTimer.cancel();
    draw();
  };
  const toBoard = (): void => show(BOARD);
  const note = (shown: Note): void => show({ kind: "note", note: shown }, NOTE_MS);

  /** What to say once the hints are over: a part unread, or a sample day; null when there is nothing to say. */
  const welcomeNote = (): Note | null => {
    const unread = problemsOf(plans).length;
    if (unread > 0) return NOTES.unread(unread);
    return plans.sample ? NOTES.sample : null;
  };

  /**
   * What to say once the hints are over, however they ended (or at once when there were none). Otherwise the board,
   * drawn now.
   */
  const welcome = (): void => {
    const said = welcomeNote();
    if (said !== null) note(said);
    else draw();
  };

  const hints = createHints(
    () => {
      if (hints.card === null && loaded) welcome();
      else draw();
    },
    markHintsSeen,
    Date.now,
    // OK has nothing to switch to while one plan serves every day: its card is left out.
    (card) => card[0] === "ok" && loaded && !plans.two,
  );

  const beginTips = (): void => {
    tipsBegun = true;
    hints.start();
  };

  /** Works out the board for the time now. From the minute's tick, a block just begun moves up with a chime. */
  const refresh = (fromTick: boolean): void => {
    const time = Date.now();
    const before = board;
    board = boardAt(time, zone.offset, plans, override);
    // A look at a block the day no longer has (a new day, a day retyped) ends.
    const lost = board === null || (mode.kind === "peek" && entryAt(board, mode.start) === null);
    if (board !== null && fromTick && loaded && hints.card === null) {
      const now = board.entries[board.nowIndex];
      const next = board.entries[board.nowIndex + 1];
      // Not while a picture is being chosen: the picker stays, and the board it goes back to has the new block.
      if (before !== null && !sameNow(before, board) && time - now.start < FRESH_MS && mode.kind !== "pick") {
        player.play("change");
        show({ kind: "move", from: before.entries[before.nowIndex].block.picture, to: now.block.picture, back: false, preview: false }, MOVE_MS);
        return;
      }
      if (config.headsUp > 0 && board.untilNext === config.headsUp && chimedFor !== next.start) {
        chimedFor = next.start;
        player.play("headsup");
      }
    }
    if (lost && mode.kind !== "note") show(BOARD);
    else draw();
  };

  const onTick = (): void => {
    ticks += 1;
    if (ticks % ZONE_EVERY === 0) {
      void zone.refresh().then((changed) => {
        if (changed && !stopped) refresh(false);
      });
    }
    refresh(true);
    tick.start(MINUTE - (Date.now() % MINUTE) + TICK_LATE_MS, onTick);
  };

  /** The wheel pressed past the first or last block: the front display nudges a pixel that way and back, with a low note. */
  const edge = (side: number): void => {
    if (nudge === 0) player.play("edge");
    nudge = side;
    nudgeTimer.start(NUDGE_MS, () => {
      nudge = 0;
      draw();
    });
    draw();
  };

  /** The wheel: one block earlier or later; back at the block now, the board. Past either end, the nudge. */
  const turn = (delta: number, current: Board): void => {
    const to = look(current, mode, delta);
    if (to.kind === "edge") {
      // A look stays as long as the wheel keeps pressing against the end.
      if (mode.kind === "peek") modeTimer.start(PEEK_MS, toBoard);
      edge(to.side);
    } else if (to.kind === "board") {
      toBoard();
    } else {
      show({ kind: "peek", start: to.start }, PEEK_MS);
    }
  };

  /** The pictures now and next, for the move between them. */
  const pictures = (current: Board) => ({
    from: current.entries[current.nowIndex].block.picture,
    to: current.entries[current.nowIndex + 1].block.picture,
  });

  /** The way back from "next", with the board as it is by then (a block may have begun, the day been changed). */
  const moveBack = (): void => {
    if (board === null) toBoard();
    else show({ kind: "move", ...pictures(board), back: true, preview: true }, MOVE_MS);
  };

  /** Start/Pause: the next block moves up to the big place and says how long until it, then moves back. */
  const startPause = (current: Board): void => {
    const step = whatsNext(mode);
    if (step === "back") moveBack();
    else if (step === "board") toBoard();
    else show({ kind: "move", ...pictures(current), back: false, preview: true }, MOVE_MS, () => show({ kind: "next" }, NEXT_MS, moveBack));
  };

  /** OK: the other plan for today, or why not (src/controls.ts). */
  const ok = (): void => {
    const chosen = switchPlan(localDay(Date.now(), zone.offset), plans, override);
    if (chosen.kind === "one plan") {
      note(NOTES.onePlan);
      return;
    }
    if (chosen.kind === "unreadable") {
      note(NOTES.unreadable(chosen.plan));
      return;
    }
    override = chosen.override;
    saveOverride(override);
    // The board for the new plan, not drawn: the plan's card below is the one frame this press sends, so the front
    // never shows the new board for a moment before the card.
    board = boardAt(Date.now(), zone.offset, plans, override);
    if (board === null) note(NOTES.unreadable(chosen.plan));
    else note(NOTES.plan(chosen.plan, board.entries[board.nowIndex].block));
  };

  /** Where the picker goes once done: the look it came from (its timer starts again), or the board. */
  const closePicker = (then: Mode): void => {
    if (then.kind === "peek") show(then, PEEK_MS);
    else toBoard();
  };

  /**
   * Start/Pause or OK in the picker: the picture showing is kept for every block of that name, in both plans. The one
   * the words find is no choice at all: choosing it again forgets the choice.
   */
  const keepPicture = (name: string, picture: Picture, then: Mode): void => {
    if (choose(name, picture)) {
      saveChosen(chosenPictures());
      plans = choosePlans(config.weekday, config.weekend, config.weekendDays);
      board = boardAt(Date.now(), zone.offset, plans, override);
    }
    closePicker(then);
  };

  const leave = (): void => {
    stopped = true;
    hints.stop();
    tick.cancel();
    modeTimer.cancel();
    nudgeTimer.cancel();
    stopWatching();
    player.stop();
    screen.close();
    // Not from inside the handler: with nothing else left, the unbind ends the app while this still runs.
    setTimeout(unbind, 0);
  };

  const act = (intent: Intent): void => {
    // A press during a move cuts it short, then does its job where the move was going: "next", or the board.
    if (mode.kind === "move") {
      mode = mode.preview && !mode.back ? NEXT : BOARD;
      modeTimer.cancel();
    }
    if (mode.kind === "pick") {
      const picking = mode;
      if (intent.kind === "turn") {
        show({ ...picking, picture: turnPicture(picking.picture, intent.delta) }, PICK_MS);
      } else if (intent.kind === "back") {
        // Firmware 1.3.1 takes the app's elements away on a short Back: the next frame goes whole.
        screen.reset();
        closePicker(picking.then);
      } else if (intent.kind !== "hold") {
        keepPicture(picking.name, picking.picture, picking.then);
      }
      return;
    }
    if (intent.kind === "back") {
      if (mode.kind === "board") {
        leave();
      } else {
        // One level back. Firmware 1.3.1 takes the app's elements away on a short Back: the next frame goes whole.
        screen.reset();
        toBoard();
      }
      return;
    }
    // A note ends at the first control, which then does what it does on the board.
    if (mode.kind === "note") mode = BOARD;
    if (intent.kind === "ok") ok();
    else if (board === null) note(NOTES.broken);
    else if (intent.kind === "hold") show(picker(board, mode), PICK_MS);
    else if (intent.kind === "turn") turn(intent.delta, board);
    else startPause(board);
  };

  const decode = createDecoder();
  const unbind = listen("input", (event) => {
    if (stopped) return;
    const intent = decode(event);
    if (intent === null) return;
    pressed = true;
    // While a hint card shows, a control moves on one card and does nothing else; Back puts the cards away and stays.
    if (hints.card !== null) {
      if (intent.kind === "back") {
        // Firmware 1.3.1 takes the app's elements away on a short Back: the next frame goes whole.
        screen.reset();
        hints.end();
      } else {
        hints.step(intent.kind === "turn");
      }
      return;
    }
    if (loaded || intent.kind === "back") act(intent);
    else draw();
  });

  // The hint cards begin before the settings are taken (at once when a copy was kept), so a first launch opens on them.
  if (!hintsSeen()) beginTips();
  const stopWatching = watchConfig(
    () => readSettings(APP),
    (next) => {
      const first = !loaded;
      const retyped =
        first ||
        JSON.stringify(next.weekday) !== JSON.stringify(config.weekday) ||
        JSON.stringify(next.weekend) !== JSON.stringify(config.weekend) ||
        next.weekendDays.join() !== config.weekendDays.join();
      config = next;
      loaded = true;
      // Show tips on Always: the cards at every launch, from the first settings, unless a control was used already.
      // Settings the bar did not give in time count as Once.
      if (first && config.showTips && !tipsBegun && !pressed) beginTips();
      if (!retyped) {
        draw();
        return;
      }
      plans = choosePlans(config.weekday, config.weekend, config.weekendDays);
      if (hints.card === null && welcomeNote() !== null) {
        // The board is worked out but not drawn: the note shows first, with no flash of the board before it.
        board = boardAt(Date.now(), zone.offset, plans, override);
        welcome();
      } else {
        refresh(false);
      }
    },
    report,
    { config: loadKeptSettings(), keep: keepSettings },
  );

  draw();
  tick.start(MINUTE - (Date.now() % MINUTE) + TICK_LATE_MS, onTick);
  void readAddress().then((found) => {
    address = found;
    if (found !== null && !stopped) draw();
  });
  void zone.refresh().then(() => {
    if (!stopped) refresh(false);
  });
}

main();
