import type { Plane } from './plane.ts';
import { inked, markOf, printed } from './print.ts';
import type { WheelReading } from './read.ts';
import { maskOf, type P2, type View } from './segment.ts';
import { toPhoto, toRound } from './shape.ts';
import type { Pixels } from './types.ts';

/*
 * Whatever else is in front of a wheel.
 *
 * front.ts looks for the parts every bike has, where every bike has them. This looks for anything:
 * a flower, a blade of grass, a post, a bottle, a fork seen from an angle that no drawing of a bike
 * predicts. The wheel gives it away. Rim and tyre are one ring, so wherever the ring is broken
 * something stands in front of it. Each break is shown to the segmentation model, which is asked
 * what is there; the whole of that thing, not only the part over the rim, is then in front.
 *
 * The rim's own lettering breaks the ring too. It is told apart by never reaching the tyre, and by
 * being white, or a word: see print.ts. Sun on carbon is warm, and shade on white lettering is blue,
 * but neither is deeply coloured, and that tells them from petals, leaves and a painted frame.
 */

const DIRECTIONS = 360;
const ACROSS = 18;

interface Break {
  /** Its cells: `direction * ACROSS + step across the band`. */
  cells: number[];
  touchesTyre: boolean;
  /** Its mean colour. */
  tint: number;
  light: number;
}

/** The band from a rim's inner edge to its tyre's outer edge, as a grid of places in the photo. */
function bandOf(wheel: WheelReading): { x: Float32Array; y: Float32Array } | null {
  const { shape, inner, tyre } = wheel;
  if (!tyre) return null;
  const back = toPhoto(shape);
  const x = new Float32Array(DIRECTIONS * ACROSS);
  const y = new Float32Array(DIRECTIONS * ACROSS);
  for (let d = 0; d < DIRECTIONS; d++) {
    const th = (d * 2 * Math.PI) / DIRECTIONS;
    const c = Math.cos(th);
    const s = Math.sin(th);
    for (let a = 0; a < ACROSS; a++) {
      const t = (a + 0.5) / ACROSS;
      const r = inner.r + (tyre.r - inner.r) * t;
      const cx = inner.cx + (tyre.cx - inner.cx) * t;
      const cy = inner.cy + (tyre.cy - inner.cy) * t;
      x[d * ACROSS + a] = cx + (back.a * c + back.b * s) * r;
      y[d * ACROSS + a] = cy + (back.c * c + back.d * s) * r;
    }
  }
  return { x, y };
}

export interface InFront {
  /** A mask from the model, in the view's own cells. */
  m: Float32Array;
  /** How much of the break it accounts for, 0 to 1. */
  score: number;
  /** Its size where it crosses the ring, in square millimetres. */
  mm2: number;
}

export interface Breaks {
  things: InFront[];
  /** Whether a photo pixel, by its place in the photo's bytes, is a colour no rim or tyre has. */
  coloured: (o: number) => boolean;
  /** Whether a photo pixel could be a rim's white lettering. */
  pale: (o: number) => boolean;
  /** Whether its colour, leaving brightness aside, is hardly met anywhere round the wheel or through it. */
  foreign: (o: number) => boolean;
}

/** Tells the colours that are hardly met off a wheel's ring from those that are. */
function foreignTo(px: Pixels, W: number, H: number, wheel: WheelReading, plane: Plane) {
  const SHADES = 12;
  const { inner, tyre, shape } = wheel;
  const outer = tyre ?? inner;
  const { a, b, c, d } = toRound(shape);
  const kind = (o: number) => {
    const light = 0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2] + 12;
    const shade = (v: number) =>
      Math.min(SHADES - 1, Math.max(0, Math.floor((v / light + 1) * (SHADES / 2))));
    return shade(px[o] - px[o + 1]) * SHADES + shade(px[o + 1] - px[o + 2]);
  };
  const met = new Float32Array(SHADES * SHADES);
  const reach = outer.r * 1.16;
  const far = (e: { cx: number; cy: number }, x: number, y: number) =>
    Math.hypot(a * (x - e.cx) + b * (y - e.cy), c * (x - e.cx) + d * (y - e.cy));
  for (let y = Math.max(0, Math.floor(outer.cy - reach)); y < Math.min(H, outer.cy + reach); y++)
    for (let x = Math.max(0, Math.floor(outer.cx - reach)); x < Math.min(W, outer.cx + reach); x++)
      if (
        far(inner, x + 0.5, y + 0.5) < inner.r - plane.pxPerMm ||
        far(outer, x + 0.5, y + 0.5) > outer.r + plane.pxPerMm
      )
        met[kind((y * W + x) * 4)]++;
  // fifty square millimetres of it: a valve or a nipple may well be the colour of the rim's badge
  const few = 50 * plane.pxPerMm ** 2 * shape.q;
  return (o: number) => met[kind(o)] < few;
}

/**
 * Finds what breaks a wheel's ring.
 *
 * @param ring the model's own mask of the ring, from the closer look
 * @param most how many breaks to ask about, biggest first
 */
export async function findBreaks<E>(
  view: View<E>,
  px: Pixels,
  W: number,
  H: number,
  wheel: WheelReading,
  ring: Float32Array,
  most = 9,
): Promise<Breaks> {
  const none: Breaks = { things: [], coloured: () => false, pale: () => false, foreign: () => false };
  const band = bandOf(wheel);
  if (!band || !wheel.tyre) return none;
  const n = DIRECTIONS * ACROSS;
  const k = view.plane.pxPerMm;
  /** 1 the ring, 0 a break, 2 out of the picture. */
  const state = new Uint8Array(n);
  const tint = new Float32Array(n);
  const light = new Float32Array(n);
  const ringTint: number[] = [];
  const ringLight: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = Math.round(band.x[i]);
    const y = Math.round(band.y[i]);
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) {
      state[i] = 2;
      continue;
    }
    const o = (y * W + x) * 4;
    const r = px[o];
    const g = px[o + 1];
    const b = px[o + 2];
    tint[i] = Math.max(r, g, b) - Math.min(r, g, b);
    light[i] = 0.3 * r + 0.59 * g + 0.11 * b;
    if (view.valueAt(ring, band.x[i], band.y[i]) > 0) {
      state[i] = 1;
      ringTint.push(tint[i]);
      ringLight.push(light[i]);
    }
  }
  if (ringTint.length < n * 0.15) return none;
  ringTint.sort((p, q) => p - q);
  ringLight.sort((p, q) => p - q);
  /** Past this a colour is not the ring's, however the sun falls on it. */
  const strange = Math.max(38, ringTint[Math.floor(ringTint.length * 0.9)] + 16);
  const dark = ringLight[ringLight.length >> 1];
  const coloured = (o: number) => {
    const top = Math.max(px[o], px[o + 1], px[o + 2]);
    const apart = top - Math.min(px[o], px[o + 1], px[o + 2]);
    return apart > strange && apart > 0.3 * top;
  };
  const pale = (o: number) => {
    const top = Math.max(px[o], px[o + 1], px[o + 2]);
    const apart = top - Math.min(px[o], px[o + 1], px[o + 2]);
    return apart < 0.24 * top && 0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2] > dark + 28;
  };
  const byteOf = (i: number) => (Math.round(band.y[i]) * W + Math.round(band.x[i])) * 4;
  // What the model left out but looks just like the ring next to it is the ring: it is sparing in
  // shadow, and a black stay over a black rim is front.ts's business.
  for (let i = 0; i < n; i++)
    if (state[i] === 0 && tint[i] < strange * 0.7 && Math.abs(light[i] - dark) < 30) state[i] = 1;
  // and what it took in, but is plainly another colour, is not
  for (let i = 0; i < n; i++) if (state[i] === 1 && coloured(byteOf(i))) state[i] = 0;

  const allBreaks = () => {
    const breaks: Break[] = [];
    const seen = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (state[i] !== 0 || seen[i]) continue;
      const cells = [i];
      seen[i] = 1;
      for (let q = 0; q < cells.length; q++) {
        const d = Math.floor(cells[q] / ACROSS);
        const a = cells[q] % ACROSS;
        for (const [dd, da] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const a2 = a + da;
          if (a2 < 0 || a2 >= ACROSS) continue;
          const j = ((d + dd + DIRECTIONS) % DIRECTIONS) * ACROSS + a2;
          if (state[j] === 0 && !seen[j]) {
            seen[j] = 1;
            cells.push(j);
          }
        }
      }
      const mean = (v: Float32Array) => cells.reduce((t, c) => t + v[c], 0) / cells.length;
      breaks.push({
        cells,
        touchesTyre: cells.some((c) => c % ACROSS >= ACROSS * 0.8),
        tint: mean(tint),
        light: mean(light),
      });
    }
    return breaks;
  };

  /** How high a cell is, across the band, and how large, in millimetres. */
  const highMm = (wheel.tyre.r - wheel.inner.r) / k / ACROSS;
  const cellMm2 = ((2 * Math.PI * (wheel.inner.r + wheel.tyre.r)) / 2 / k / DIRECTIONS) * highMm;
  // Words in another colour. The model, asked what a letter is, takes in the whole word and the rim
  // round it. So print is taken for the ring it is on: front.ts goes by its own pixels.
  const foreign = foreignTo(px, W, H, wheel, view.plane);
  const colour = (c: number) => {
    const o = byteOf(c);
    return [px[o], px[o + 1], px[o + 2]] as const;
  };
  const { patch, inks } = printed(
    allBreaks()
      .filter((b) => {
        const over = b.cells.filter((c) => c % ACROSS === 0 || c % ACROSS >= ACROSS * 0.8);
        return b.tint >= strange && over.length <= 0.1 * b.cells.length;
      })
      .map((b) => {
        const at = b.cells.flatMap((c): P2[] => {
          const [x, y] = view.plane.fromPhoto(band.x[c], band.y[c]);
          const half = highMm / 2 / Math.hypot(x, y);
          return [
            [x * (1 - half), y * (1 - half)],
            [x * (1 + half), y * (1 + half)],
          ];
        });
        return { ...markOf(b.cells, at, colour), foreign: b.cells.filter((c) => foreign(byteOf(c))).length };
      }),
  );
  for (const c of patch) state[c] = 1;
  if (inks.length)
    for (let c = 0; c < n; c++)
      if (state[c] === 0 && inked(inks, Math.hypot(...view.plane.fromPhoto(band.x[c], band.y[c])), colour(c)))
        state[c] = 1;

  const real = allBreaks()
    .filter((b) => {
      const mm2 = b.cells.length * cellMm2;
      const lettering = !b.touchesTyre && b.tint < strange && b.light > dark + 28;
      // A sliver along one side of the band is the ring's edge drawn a little out, with what lies
      // behind the wheel showing past it. Something in front comes well across.
      const steps = new Set(b.cells.map((c) => c % ACROSS));
      const across = steps.size >= ACROSS / 3 && [7, 8, 9, 10].some((a) => steps.has(a));
      return mm2 > 45 && !lettering && across;
    })
    .sort((p, q) => q.cells.length - p.cells.length)
    .slice(0, most);

  const things: InFront[] = [];
  const covered = (m: Float32Array, c: number) => view.valueAt(m, band.x[c], band.y[c]) > 0;
  for (const b of real) {
    // already part of something found: a stem that crosses the ring twice
    const known = things.some((t) => b.cells.filter((c) => covered(t.m, c)).length > 0.7 * b.cells.length);
    if (known) continue;
    const inside = new Set(b.cells);
    // the cell furthest from the break's edge, to point at the thing's middle
    let mid = b.cells[0];
    let most2 = -1;
    for (const c of b.cells) {
      let reach = 0;
      const d = Math.floor(c / ACROSS);
      const a = c % ACROSS;
      for (let q = 1; q < 14; q++) {
        const all = [
          [d + q, a],
          [d - q, a],
        ].every(([e, f]) => inside.has(((e + DIRECTIONS) % DIRECTIONS) * ACROSS + f));
        if (!all) break;
        reach = q;
      }
      const centred = reach - Math.abs(a - ACROSS / 2) * 0.05;
      if (centred > most2) {
        most2 = centred;
        mid = c;
      }
    }
    const at = (c: number): P2 => view.plane.fromPhoto(band.x[c], band.y[c]);
    // the ring itself, a little way round on either side, is not it
    const not: P2[] = [];
    const d0 = Math.floor(mid / ACROSS);
    for (const way of [1, -1]) {
      for (let q = 2; q < 60; q++) {
        const c = ((d0 + way * q + DIRECTIONS) % DIRECTIONS) * ACROSS + Math.floor(ACROSS * 0.6);
        if (state[c] === 1 && state[(c + way * 3 * ACROSS + n) % n] === 1) {
          not.push(at((c + way * 2 * ACROSS + n) % n));
          break;
        }
      }
    }
    const answer = await view.ask([at(mid)], not);
    let best: { m: Float32Array; score: number; leak: number } | null = null;
    for (let j = 0; j < 4; j++) {
      const m = maskOf(answer, j);
      const holds = b.cells.filter((c) => covered(m, c)).length / b.cells.length;
      let on = 0;
      let all = 0;
      for (let c = 0; c < n; c += 5) {
        if (state[c] !== 1) continue;
        all++;
        if (covered(m, c)) on++;
      }
      const leak = on / Math.max(1, all);
      const score = holds - 3 * leak;
      if (!best || score > best.score) best = { m: m.slice(), score, leak };
    }
    if (best && best.score > 0.45 && best.leak < 0.09)
      things.push({ m: best.m, score: best.score, mm2: b.cells.length * cellMm2 });
  }
  return { things, coloured, pale, foreign };
}
