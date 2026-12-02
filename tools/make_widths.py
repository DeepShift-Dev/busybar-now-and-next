#!/usr/bin/env python3
"""
Writes src/widths.ts: how wide every printable letter is in the fonts Now & Next lays out by hand.

    python3 tools/make_widths.py

The numbers are the fonts' own advances, read from busy-lib's font maps (node_modules/@busy-app/busy-lib). The app
needs them to decide, before a frame is sent, whether a name and a time fit side by side on the 72 px display. A
table of 95 numbers per font costs far less heap than the library's full font maps.
"""

import json
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
MAPS = APP / "node_modules/@busy-app/busy-lib/dist/Utils/font/maps"
OUT = APP / "src/widths.ts"
FONTS = ("tiny", "small", "normal", "bold")


def advances(font):
    """Advance in px of every character from space (32) to tilde (126)."""
    raw = json.loads((MAPS / f"{font}.json").read_text())["fonts"][font]
    runs, table, prev = raw["runs"], [], raw["firstCode"]
    for i in range(0, len(runs), 5):
        first = prev + runs[i]
        last = first + runs[i + 1]
        table.append((first, last, runs[i + 2]))
        prev = last
    return [next((w for a, b, w in table if a <= c <= b), raw["fallback"][0]) for c in range(32, 127)]


def main():
    lines = [
        "// How wide text comes out on the BUSY Bar, so the app can tell before drawing whether a name and a time fit",
        "// side by side. Written by tools/make_widths.py from busy-lib's font maps: each list holds the advance in px of",
        "// the characters from space (32) to tilde (126). Do not edit by hand.",
        "",
    ]
    for font in FONTS:
        values = advances(font)
        lines.append(f"const {font.upper()} = [{', '.join(str(v) for v in values)}];")
    lines += [
        "",
        "export type Font = " + " | ".join(f'"{f}"' for f in FONTS) + ";",
        "",
        "const TABLES: Record<Font, readonly number[]> = { " + ", ".join(f"{f}: {f.upper()}" for f in FONTS) + " };",
        "",
        "/** Width in px of a text as drawn: the sum of its advances, less the gap after the last letter. */",
        "export function textWidth(text: string, font: Font): number {",
        "  const table = TABLES[font];",
        "  let sum = 0;",
        "  for (let i = 0; i < text.length; i += 1) sum += table[text.charCodeAt(i) - 32] ?? table[0];",
        "  return text.length === 0 ? 0 : sum - 1;",
        "}",
        "",
    ]
    OUT.write_text("\n".join(lines))
    print(OUT.relative_to(APP))


if __name__ == "__main__":
    main()
