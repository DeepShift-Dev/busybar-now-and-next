// The app's three sounds, made by tools/make_sounds.py: a soft chime when a block begins, one soft note for the
// heads-up before it, and a low note when the wheel turns past the first or last block. All stay off while the Sounds
// setting is off; each comes with a sign on the display too.
import { playSound, stopSound } from "./bar.ts";

export type Sound = "change" | "headsup" | "edge";

/** How long each sound lasts, in ms: the lengths tools/make_sounds.py prints. */
const LASTS: Record<Sound, number> = { change: 1300, headsup: 700, edge: 120 };

export interface Player {
  play(sound: Sound): void;
  /** Stops the sound, if one is still playing. */
  stop(): void;
}

export function createPlayer(app: string, enabled: () => boolean, report: (err: unknown) => void): Player {
  /** When the sound that plays now ends, in ms since 1970. */
  let until = 0;
  return {
    play(sound) {
      if (!enabled()) return;
      until = Date.now() + LASTS[sound];
      void playSound(app, `sounds/${sound}.snd`).catch(report);
    },
    stop() {
      // The bar refuses a stop when nothing plays: ask only while a sound does.
      if (Date.now() >= until) return;
      until = 0;
      void stopSound().catch(() => undefined);
    },
  };
}
