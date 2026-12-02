// The app's one way to the displays. It keeps a single request in flight, sends only the elements that changed (at
// most MOST_AT_ONCE to a request: a big request needs more memory than the app has), and takes away the ones a new
// frame no longer has.
//
// A screen gives way to the next in one request: the elements the new frame no longer has go in the same draw as the
// new ones, moved off the display under their own ids (x OFF_X). The bar applies a request whole, so the next thing it
// shows is the new screen alone: never the old words under the new ones, and never a moment with nothing (the bar's
// bright "Loading..." screen). The bar has no way to take an element away inside a draw, so a clear of those ids
// follows; they are off the display by then, so it shows nothing.
//
// A request can be refused. Firmware 1.5.1 answers 409 to every draw and clear of an app while a BUSY or custom timer
// runs: its timer screen holds the displays. Nothing breaks: the newest frame is kept and sent again, after a clear
// and whole, every RETRY_MS until the bar takes it. That refusal is expected, so it is not reported.
import type { Displays, Element } from "./bar.ts";
import { createTimer } from "./timer.ts";

/** The most elements sent in one request. */
const MOST_AT_ONCE = 20;
/** Where an element the new frame no longer has waits for its clear: far off the display. */
export const OFF_X = -1000;
/** How long a frame the bar did not take waits before it is sent again. */
export const RETRY_MS = 5000;

/** Whether the bar refused because something of higher priority holds the displays. */
export function refused(err: unknown): boolean {
  if (err === null || typeof err !== "object") return false;
  const { status, message } = err as { status?: unknown; message?: unknown };
  return status === 409 || (typeof message === "string" && /low priority/i.test(message));
}

export interface Screen {
  /** Shows this frame. Frames asked for while one is being sent are skipped, except the newest. */
  show(frame: readonly Element[]): void;
  /**
   * After a short Back: the next frame is sent whole, every element again, with the old ones moved off in the same
   * request, as firmware 1.3.1 takes the app's elements away on Back. Nothing is cleared first.
   */
  reset(): void;
  /** Stops sending. */
  close(): void;
}

interface Sent {
  readonly element: Element;
  readonly json: string;
}

export function createScreen(displays: Displays, report: (err: unknown) => void, retryMs = RETRY_MS): Screen {
  /** What the displays show, as far as the app knows: element id to the element as last sent. */
  let shown = new Map<string, Sent>();
  let wanted: readonly Element[] | null = null;
  let busy = false;
  let closed = false;
  /** After a failed request: the displays are in an unknown state, so the next frame clears them and goes whole. */
  let clearFirst = false;
  /** After reset(): the next frame sends every element again, not only the changed ones. */
  let whole = false;
  /** Goes up with every reset(): a request on its way when the displays were cleared may well fail. */
  let resets = 0;
  /** From a failed request until one goes through: a run of the same failure is reported once. */
  let failing = false;
  const retry = createTimer();

  async function send(frame: readonly Element[]): Promise<void> {
    if (clearFirst) {
      shown = new Map();
      await displays.clear();
      clearFirst = false;
    }
    const resend = whole;
    whole = false;
    const next = new Map<string, Sent>();
    const changed: Element[] = [];
    for (const element of frame) {
      const before = shown.get(element.id);
      // The very same object as last time has not changed: the back display's day bar is a long text to compare, and
      // back.ts hands back the same object while the day, the focus and the minute stay the same.
      if (!resend && before !== undefined && before.element === element) {
        next.set(element.id, before);
        continue;
      }
      const json = JSON.stringify(element);
      next.set(element.id, { element, json });
      if (resend || before === undefined || before.json !== json) changed.push(element);
    }
    const gone: string[] = [];
    // Every element the new frame no longer has, as last drawn but off the display: in the first request, with as
    // many of the changed ones as fit. Should the frame need more than one request, the old screen is gone at once
    // and the new one is whole a request later, which reads far better than old and new together.
    const away: Element[] = [];
    shown.forEach((sent, id) => {
      if (next.has(id)) return;
      gone.push(id);
      away.push({ ...sent.element, x: OFF_X } as Element);
    });
    const all = [...away, ...changed];
    for (let at = 0; at < all.length; at += MOST_AT_ONCE) await displays.draw(all.slice(at, at + MOST_AT_ONCE));
    if (gone.length > 0) await displays.clear(gone);
    shown = next;
  }

  async function pump(): Promise<void> {
    if (busy || retry.pending) return;
    busy = true;
    while (wanted !== null && !closed) {
      const frame = wanted;
      wanted = null;
      const began = resets;
      try {
        await send(frame);
        failing = false;
      } catch (err) {
        // The displays are in an unknown state now: the newest frame goes again, after a clear.
        clearFirst = true;
        if (wanted === null) wanted = frame;
        if (closed) break;
        // Overtaken by a reset: firmware 1.3.1 takes the app's elements away on Back, and taking one away again is
        // refused. Not worth a word, and the frame goes again at once.
        if (began !== resets) continue;
        if (!failing && !refused(err)) report(err);
        failing = true;
        retry.start(retryMs, () => void pump());
        break;
      }
    }
    busy = false;
  }

  return {
    show(frame) {
      wanted = frame;
      void pump();
    },
    reset() {
      whole = true;
      resets += 1;
    },
    close() {
      closed = true;
      retry.cancel();
    },
  };
}
