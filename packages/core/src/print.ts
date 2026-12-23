import { RIM_EDGE_RADIUS_MM } from './constants.ts';
import type { P2 } from './segment.ts';

/*
 * What is printed on a rim or a tyre, told from what stands in front of it.
 *
 * Both break up the ring of black that rim and tyre make. But print keeps clear of the ring's edges,
 * runs along it as a word does, and comes again further round.
 */

/** A patch of the ring that is not black, and reaches neither of its edges. */
export interface Mark {
  /** Its pixels, or cells: whatever it was found by. */
  patch: number[];
  /** From where to where along the ring, in degrees, the first of them from 0 to 360. */
  from: number;
  to: number;
  /** And across it, in millimetres from the hub. */
  low: number;
  high: number;
  /** Its colour, leaving brightness aside: red over green, and green over blue, as shares of its light. */
  hue: readonly [number, number];
  /** Whether its colours are also met just beside it off the ring, where a petal's or a leaf's would be. */
  met?: boolean;
  /** How many of its pixels are of a colour hardly met anywhere round the wheel. */
  foreign?: number;
}

/**
 * @param at     where the patch is, in millimetres from the hub
 * @param colour each of its pixels' colours
 */
export function markOf(
  patch: number[],
  at: readonly P2[],
  colour: (o: number) => readonly [number, number, number],
): Mark {
  const middle = Math.atan2(at[0][1], at[0][0]);
  let from = 0;
  let to = 0;
  let low = Infinity;
  let high = 0;
  for (const [x, y] of at) {
    let d = Math.atan2(y, x) - middle;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    from = Math.min(from, d);
    to = Math.max(to, d);
    const r = Math.hypot(x, y);
    low = Math.min(low, r);
    high = Math.max(high, r);
  }
  const all = [0, 0, 0];
  for (const o of patch) colour(o).forEach((v, c) => (all[c] += v));
  const light = Math.max(1, 0.3 * all[0] + 0.59 * all[1] + 0.11 * all[2]);
  const start = (((middle + from) * 180) / Math.PI + 360) % 360;
  return {
    patch,
    from: start,
    to: start + ((to - from) * 180) / Math.PI,
    low,
    high,
    hue: [(all[0] - all[1]) / light, (all[1] - all[2]) / light],
  };
}

/** Marks that follow one another along the ring at one height, as the letters of a word do. */
interface Word {
  marks: Mark[];
  from: number;
  to: number;
  low: number;
  high: number;
}

/** Letters no further apart than this are one word's, in millimetres. */
const GAP_MM = 22;

function wordsOf(marks: readonly Mark[]): Word[] {
  const left = [...marks].sort((p, q) => p.from - q.from);
  // Start after the ring's longest stretch without a mark, so that no word is cut in two at 0 degrees.
  let reach = Math.max(...left.map((m) => m.to)) - 360;
  let widest = -Infinity;
  let first = 0;
  left.forEach((m, i) => {
    if (m.from - reach > widest) [widest, first] = [m.from - reach, i];
    reach = Math.max(reach, m.to);
  });
  for (const m of left.splice(0, first)) left.push({ ...m, from: m.from + 360, to: m.to + 360 });

  const words: Word[] = [];
  while (left.length) {
    const start = left.shift() as Mark;
    const word: Word = { marks: [start], from: start.from, to: start.to, low: start.low, high: start.high };
    for (let more = true; more;) {
      more = false;
      for (let i = 0; i < left.length; i++) {
        const next = left[i];
        const shared = Math.min(word.high, next.high) - Math.max(word.low, next.low);
        const gap = ((next.from - word.to) * Math.PI * word.low) / 180;
        if (gap > GAP_MM || shared < 0.5 * Math.min(word.high - word.low, next.high - next.low)) continue;
        word.marks.push(next);
        left.splice(i, 1);
        word.to = Math.max(word.to, next.to);
        word.low = Math.min(word.low, next.low);
        word.high = Math.max(word.high, next.high);
        more = true;
        break;
      }
    }
    words.push(word);
  }
  return words;
}

/** A colour the rim is printed in, and how far from the hub, in millimetres. */
export interface Ink {
  hue: readonly [number, number];
  low: number;
  high: number;
}

const apart = (p: readonly [number, number], q: readonly [number, number]) =>
  Math.hypot(p[0] - q[0], p[1] - q[1]);

/**
 * Which patches are print, and in what ink.
 *
 * A word is much longer along the ring than it is high; a petal or a leaf is not, nor are a few of
 * them side by side as long as that. A badge can be as short as a petal, but where there is one petal
 * there are more: a badge is told by a colour that is met nowhere else round the wheel.
 */
export function printed(marks: readonly Mark[]): { patch: number[]; inks: Ink[] } {
  const patch: number[] = [];
  const found: (Ink & { foreign: boolean })[] = [];
  for (const { marks: letters, from, to, low, high } of marks.length ? wordsOf(marks) : []) {
    const pixels = letters.flatMap((m) => m.patch);
    const foreign = letters.reduce((t, m) => t + (m.foreign ?? 0), 0) > 0.5 * pixels.length;
    const longer = letters.some((m) => m.met) ? 4.5 : 2.6;
    if (!foreign && ((to - from) * Math.PI * low) / 180 <= longer * (high - low)) continue;
    patch.push(...pixels);
    const mean = (c: 0 | 1) => letters.reduce((t, m) => t + m.hue[c] * m.patch.length, 0) / pixels.length;
    found.push({ hue: [mean(0), mean(1)], low, high, foreign });
  }
  // One row of leaves can pass for a word, and what it says of its colour is wrong: more than one word
  // has to say it, or a colour that no leaf about has. White and grey are on too many other things.
  const inks = found.filter(
    (w) =>
      w.high < RIM_EDGE_RADIUS_MM + 4 &&
      Math.hypot(...w.hue) > 0.3 &&
      (w.foreign ||
        found.some(
          (v) =>
            v !== w &&
            apart(v.hue, w.hue) < 0.2 &&
            Math.min(v.high, w.high) - Math.max(v.low, w.low) >
              0.6 * Math.max(v.high - v.low, w.high - w.low),
        )),
  );
  return { patch, inks };
}

/**
 * Whether something of this colour, this far from the hub, is in one of a wheel's inks. What is
 * printed once round a rim is printed again: the word half behind the chainring, or with a leaf up
 * against it, is told by the one that is clear of everything.
 */
export function inked(
  inks: readonly Ink[],
  mm: number,
  [r, g, b]: readonly [number, number, number],
): boolean {
  const light = Math.max(1, 0.3 * r + 0.59 * g + 0.11 * b);
  return inks.some(
    ({ hue, low, high }) =>
      mm > low - 3 && mm < high + 3 && apart([(r - g) / light, (g - b) / light], hue) < 0.25,
  );
}
