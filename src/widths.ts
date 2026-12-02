// How wide text comes out on the BUSY Bar, so the app can tell before drawing whether a name and a time fit
// side by side. Written by tools/make_widths.py from busy-lib's font maps: each list holds the advance in px of
// the characters from space (32) to tilde (126). Do not edit by hand.

const TINY = [3, 2, 4, 6, 4, 5, 5, 2, 3, 3, 4, 4, 2, 4, 2, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 2, 2, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 4, 6, 5, 5, 4, 5, 4, 4, 4, 5, 6, 6, 4, 6, 5, 3, 5, 3, 4, 4, 3, 4, 4, 4, 4, 4, 3, 3, 4, 2, 2, 4, 2, 6, 4, 4, 4, 4, 3, 4, 4, 4, 4, 6, 4, 4, 4, 4, 2, 4, 5];
const SMALL = [2, 2, 4, 6, 4, 5, 5, 2, 3, 3, 4, 4, 2, 3, 2, 3, 4, 3, 4, 4, 4, 4, 4, 4, 4, 4, 2, 3, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 2, 4, 5, 4, 6, 5, 5, 5, 5, 5, 5, 4, 5, 4, 6, 4, 4, 4, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 3, 4, 4, 2, 3, 4, 2, 6, 4, 4, 4, 4, 3, 4, 3, 4, 4, 6, 4, 4, 4, 4, 2, 4, 5];
const NORMAL = [5, 3, 4, 6, 6, 8, 7, 2, 3, 3, 4, 6, 3, 4, 4, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 2, 3, 4, 6, 4, 6, 8, 6, 6, 6, 6, 6, 6, 6, 6, 4, 5, 6, 5, 8, 6, 6, 6, 6, 6, 6, 6, 6, 6, 8, 6, 6, 6, 3, 5, 3, 6, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 5, 4, 6, 5, 5, 5, 5, 4, 5, 5, 5, 6, 6, 6, 5, 5, 4, 3, 4, 6];
const BOLD = [5, 4, 4, 8, 9, 9, 8, 2, 4, 4, 4, 7, 3, 4, 4, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 2, 3, 5, 7, 5, 7, 10, 7, 7, 7, 7, 6, 6, 7, 7, 5, 6, 7, 6, 10, 8, 7, 7, 7, 7, 7, 7, 7, 8, 11, 7, 7, 7, 4, 6, 4, 7, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 5, 5, 6, 5, 8, 6, 6, 6, 6, 5, 6, 6, 6, 7, 8, 7, 6, 6, 5, 4, 5, 6];

export type Font = "tiny" | "small" | "normal" | "bold";

const TABLES: Record<Font, readonly number[]> = { tiny: TINY, small: SMALL, normal: NORMAL, bold: BOLD };

/** Width in px of a text as drawn: the sum of its advances, less the gap after the last letter. */
export function textWidth(text: string, font: Font): number {
  const table = TABLES[font];
  let sum = 0;
  for (let i = 0; i < text.length; i += 1) sum += table[text.charCodeAt(i) - 32] ?? table[0];
  return text.length === 0 ? 0 : sum - 1;
}
