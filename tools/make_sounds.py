#!/usr/bin/env python3
"""
Writes Now & Next's three sounds into src/sounds, as the BUSY Bar plays them: raw 16-bit little-endian mono samples at
44100 a second, with no header.

    python3 tools/make_sounds.py

- change.snd: a block begins. Two soft bell notes, a fourth apart, rising: calm enough to hear all day.
- headsup.snd: the next block is a few minutes away. One note, the first of the two, about as loud as the chime
  (the bottom of the house cue range, about -16 dBFS) so it is noticed across a room.
- edge.snd: the wheel turned past the first or last block. A short, low knock an octave under the chime's first note,
  at the house soft level (about -20 dBFS): heard up close, never across the room.

Each note is a sine with a little of its octave, struck softly (a 6 ms rise) and left to ring away. Standard library only.
"""

import math
import struct
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src/sounds"
RATE = 44100
G4, G5, C6 = 392.00, 783.99, 1046.50


def bell(freq, seconds, loudness):
    """One note as floats from -1 to 1."""
    out = []
    for i in range(int(seconds * RATE)):
        t = i / RATE
        envelope = min(1.0, t / 0.006) * math.exp(-t * 4.2)
        wave = math.sin(2 * math.pi * freq * t) + 0.25 * math.sin(4 * math.pi * freq * t) * math.exp(-t * 6)
        out.append(loudness * envelope * wave / 1.25)
    return out


def knock(freq, seconds, loudness):
    """A short, damped note as floats from -1 to 1: a 4 ms rise and a quick fall."""
    out = []
    for i in range(int(seconds * RATE)):
        t = i / RATE
        envelope = min(1.0, t / 0.004) * math.exp(-t * 28)
        out.append(loudness * envelope * math.sin(2 * math.pi * freq * t))
    return out


def mix(*parts):
    """Notes laid over each other: (start in seconds, samples)."""
    length = max(int(start * RATE) + len(samples) for start, samples in parts)
    out = [0.0] * length
    for start, samples in parts:
        offset = int(start * RATE)
        for i, value in enumerate(samples):
            out[offset + i] += value
    return out


def fade_out(samples, seconds=0.05):
    n = int(seconds * RATE)
    for i in range(n):
        samples[-1 - i] *= i / n
    return samples


def save(name, samples):
    data = b"".join(struct.pack("<h", max(-32767, min(32767, round(v * 32767)))) for v in fade_out(samples))
    (OUT / f"{name}.snd").write_bytes(data)
    print(f"src/sounds/{name}.snd: {len(samples) * 1000 // RATE} ms")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    save("change", mix((0.0, bell(G5, 1.0, 0.32)), (0.22, bell(C6, 1.08, 0.30))))
    save("headsup", bell(G5, 0.7, 0.34))
    save("edge", knock(G4, 0.12, 0.36))


if __name__ == "__main__":
    main()
