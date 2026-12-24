import type { WheelFront } from './front.ts';
import type { RimWheel } from './rim.ts';
import { toPhoto, toRound } from './shape.ts';
import type { Pixels } from './types.ts';

/*
 * A bike's own front wheel by itself, as a maker would picture it: seen straight on, cut off where the tyre
 * meets the rim, and whole. The fork that stands in front of it in the photo, and the brake that hangs on
 * the fork, are filled in from the wheel itself: its spokes come round again, and so does its rim, plain or
 * lettered. Nothing is made up but the light there, which runs on from either side.
 */

/** The photo, or a finer copy of it: `k` pixels of the photo to one of these. */
export interface Copy {
  px: Pixels;
  W: number;
  H: number;
  k?: number;
}

export interface Whole {
  size: number;
  /** RGBA, clear outside the wheel. */
  px: Uint8ClampedArray<ArrayBuffer>;
}

/** The wheel is laid over itself in this many steps to a turn, compared so far out from its middle. */
const TURNS = 720;
const RINGS = 24;
const FROM = 0.12;
const TO = 0.98;
const ringAt = (i: number) => FROM + ((TO - FROM) * i) / (RINGS - 1);
/** A turn of less than this many steps only finds the same spoke again, or what is in front of it. */
const LEAST = 24;
/** What a turn costs that leaves all that is hidden hidden, in grey levels. */
const HIDDEN = 160;
/** How far past its edge the part in front still colours what is beside it, in photo pixels. */
const FRINGE = 3;
/** Where the brake is: so far out from the hub, in shares of the wheel's radius, and so far past the way to the rear hub, in turns. */
const BRAKE = { from: 0.1, to: 0.38, past: 0.045 };
/** What is either side of a hidden place is looked at over so many steps of a turn: on the rim, and among the spokes. */
const BESIDE = 14;
const ABOUT = 50;
/** The light on a rim differs by less than this from one side of the wheel to another: more is print. */
const LIT = 60;
/** So many grey levels off the rim's own colour is something printed on it. */
const PRINTED = 22;
/** Lettering within so many steps of a hidden place goes on behind it. */
const TOUCHING = 3;
/** On the rim, lettering that would come in from elsewhere counts for so much of a side that does not match. */
const PLAIN = 0.25;

/** How far round it is from one direction, in turns, to that of a place on the wheel: from 0 to 1. */
const turnsFrom = (from: number, u: number, v: number) => {
  const by = Math.atan2(v, u) / (2 * Math.PI) - from;
  return by - Math.floor(by);
};
const median = (all: number[]) => all.sort((a, b) => a - b)[all.length >> 1] ?? 0;

/**
 * @param size  how large the picture is to be, in pixels across
 * @param other the middle of the rear wheel in the photo: the brake is on that side of the fork
 */
export function wholeWheel(
  { px, W, H, k = 1 }: Copy,
  { shape, edge, inner }: RimWheel,
  front: WheelFront,
  size: number,
  other?: { cx: number; cy: number },
): Whole {
  const back = toPhoto(shape);
  // a place on the wheel is given in shares of its radius, from the middle of the rim's edge
  const photoX = (u: number, v: number) => edge.cx + edge.r * (back.a * u + back.b * v);
  const photoY = (u: number, v: number) => edge.cy + edge.r * (back.c * u + back.d * v);
  const isMarked = (x: number, y: number) => {
    const fx = Math.floor(x) - front.x0;
    const fy = Math.floor(y) - front.y0;
    return fx >= 0 && fy >= 0 && fx < front.w && fy < front.h && front.a[fy * front.w + fx] > 24;
  };
  /** Where the brake is, once it is known where the fork is: from here so far round, in turns. */
  let brake: { from: number; over: number } | null = null;
  /** Whether something is in front of a place, or right beside it, or the photo ends before it. */
  const isHidden = (u: number, v: number) => {
    const x = photoX(u, v);
    const y = photoY(u, v);
    if (x < 1 || y < 1 || x > W * k - 1 || y > H * k - 1) return true;
    if (brake) {
      const out = Math.hypot(u, v);
      if (out > BRAKE.from && out < BRAKE.to && turnsFrom(brake.from, u, v) < brake.over) return true;
    }
    return (
      isMarked(x, y) ||
      isMarked(x - FRINGE, y) ||
      isMarked(x + FRINGE, y) ||
      isMarked(x, y - FRINGE) ||
      isMarked(x, y + FRINGE)
    );
  };
  /** The colour at a place on the wheel, premultiplied, between the four nearest pixels. */
  const got = new Float32Array(4);
  const look = (u: number, v: number) => {
    const x = Math.min(W - 1.001, Math.max(0, photoX(u, v) / k - 0.5));
    const y = Math.min(H - 1.001, Math.max(0, photoY(u, v) / k - 0.5));
    const xi = x | 0;
    const yi = y | 0;
    const fx = x - xi;
    const fy = y - yi;
    const o = (yi * W + xi) * 4;
    const p = o + W * 4;
    const a = ((1 - fx) * (1 - fy) * px[o + 3]) / 255;
    const b = (fx * (1 - fy) * px[o + 7]) / 255;
    const c = ((1 - fx) * fy * px[p + 3]) / 255;
    const d = (fx * fy * px[p + 7]) / 255;
    for (let n = 0; n < 3; n++)
      got[n] = px[o + n] * a + px[o + 4 + n] * b + px[p + n] * c + px[p + 4 + n] * d;
    got[3] = 255 * (a + b + c + d);
  };
  /** How bright that is. What is clear in a picture without a ground counts as white. */
  const bright = () => 0.3 * got[0] + 0.59 * got[1] + 0.11 * got[2] + 255 - got[3];

  // --- where the fork is, halfway out, and the brake between it and the way to the rear hub
  if (other) {
    let fu = 0;
    let fv = 0;
    for (let t = 0; t < TURNS; t++) {
      const u = Math.cos((2 * Math.PI * t) / TURNS) / 2;
      const v = Math.sin((2 * Math.PI * t) / TURNS) / 2;
      if (!isHidden(u, v)) continue;
      fu += u;
      fv += v;
    }
    const round = toRound(shape);
    const dx = other.cx - edge.cx;
    const dy = other.cy - edge.cy;
    if (fu || fv) {
      const fork = Math.atan2(fv, fu) / (2 * Math.PI);
      const over = turnsFrom(fork, round.a * dx + round.b * dy, round.c * dx + round.d * dy);
      brake =
        over < 0.5
          ? { from: fork, over: over + BRAKE.past }
          : { from: fork - (1 - over) - BRAKE.past, over: 1 - over + BRAKE.past };
    }
  }

  // --- the wheel unrolled
  const cells = TURNS * RINGS;
  const grey = new Float32Array(cells);
  const colour = new Float32Array(cells * 3);
  const hidden = new Uint8Array(cells);
  const cosOf = (t: number) => Math.cos((2 * Math.PI * t) / TURNS);
  const sinOf = (t: number) => Math.sin((2 * Math.PI * t) / TURNS);
  for (let t = 0; t < TURNS; t++)
    for (let i = 0; i < RINGS; i++) {
      const u = cosOf(t) * ringAt(i);
      const v = sinOf(t) * ringAt(i);
      const o = t * RINGS + i;
      look(u, v);
      grey[o] = bright();
      colour.set(got.subarray(0, 3), o * 3);
      hidden[o] = isHidden(u, v) ? 1 : 0;
    }
  /** The rings from here on are on the rim. */
  const rim = Array.from({ length: RINGS }, (_, i) => ringAt(i)).findIndex((r) => r > inner / edge.r + 0.015);

  // --- among the spokes: by how much to turn it, so that it goes best with itself and what is hidden is
  // in sight; and then to a hair, by what is about the hidden places
  let turn = 0;
  let least = Infinity;
  for (let by = LEAST; by <= TURNS - LEAST; by++) {
    let unlike = 0;
    let both = 0;
    let shut = 0;
    let still = 0;
    for (let t = 0; t < TURNS; t++)
      for (let i = 0; i < rim; i++) {
        const o = t * RINGS + i;
        const there = (o + by * RINGS) % cells;
        shut += hidden[o];
        if (hidden[there]) still += hidden[o];
        else if (!hidden[o]) {
          unlike += Math.abs(grey[o] - grey[there]);
          both++;
        }
      }
    const cost = unlike / Math.max(1, both) + (HIDDEN * still) / Math.max(1, shut);
    if (cost < least) [turn, least] = [by, cost];
  }
  const about: number[] = [];
  for (let t = 0; t < TURNS; t++)
    for (let i = 0; i < rim; i++) {
      if (hidden[t * RINGS + i]) continue;
      for (let n = -ABOUT; n <= ABOUT; n += 5)
        if (hidden[((t + n + TURNS) % TURNS) * RINGS + i]) {
          about.push(t, i);
          break;
        }
    }
  /** Where the wheel goes when it is turned: by an angle, and then by a hair across and down. */
  let way = [(2 * Math.PI * turn) / TURNS, 0, 0];
  const unlikeBy = ([angle, across, down]: number[]) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    let sum = 0;
    for (let n = 0; n < about.length; n += 2) {
      const u = cosOf(about[n]) * ringAt(about[n + 1]);
      const v = sinOf(about[n]) * ringAt(about[n + 1]);
      look(c * u - s * v + across, s * u + c * v + down);
      sum += Math.abs(bright() - grey[about[n] * RINGS + about[n + 1]]);
    }
    return sum;
  };
  if (about.length) {
    least = unlikeBy(way);
    for (let step = 0.008; step > 0.0004; step /= 2)
      for (let better = true; better;) {
        better = false;
        for (let n = 0; n < 3; n++)
          for (const by of [step, -step]) {
            const next = way.map((v, m) => (m === n ? v + by : v));
            const cost = unlikeBy(next);
            if (cost >= least) continue;
            [way, least, better] = [next, cost, true];
          }
      }
  }

  // --- on the rim: a hidden stretch between two plain ones is plain, and its light goes from the one to the
  // other. Where lettering runs into it another stretch stands in, that lettering going on in it and none
  // coming in that does not; and how much lighter the rim is here than there
  const stands = new Float32Array(TURNS);
  /** For a plain stretch the steps either side of it, and how far a step is from the one to the other. */
  const between = new Map<number, [number, number, number]>();
  const light = new Float32Array(TURNS * RINGS * 3);
  const isShut = (t: number) => {
    for (let i = rim; i < RINGS; i++) if (hidden[((t + TURNS) % TURNS) * RINGS + i]) return true;
    return false;
  };
  for (let from = 0; from < TURNS; from++) {
    if (!isShut(from) || isShut(from - 1)) continue;
    let over = 1;
    while (over < TURNS && isShut(from + over)) over++;
    const cell = (n: number, i: number) => ((from + n + 2 * TURNS) % TURNS) * RINGS + i;
    const [before, after] = [-1, 1].map((side) =>
      Array.from({ length: BESIDE }, (_, n) => (side < 0 ? -1 - n : over + n)),
    );
    /** Whether something is printed on the rim so near a side of it: the nearest steps, or all that are looked at. */
    const isLettered = (side: number[], near: number) =>
      Array.from({ length: RINGS - rim }, (_, n) => rim + n).some((i) => {
        const plain = median(side.map((n) => grey[cell(n, i)]));
        return side.slice(0, near).some((n) => Math.abs(grey[cell(n, i)] - plain) > PRINTED);
      });
    /** Whether the two sides are so unlike that one of them is a letter's own bar, running into it. */
    const isUnlike = Array.from({ length: RINGS - rim }, (_, n) => rim + n).some((i) => {
      const [a, b] = [before, after].map((side) =>
        median(side.slice(0, TOUCHING).map((n) => grey[cell(n, i)])),
      );
      return Math.abs(a - b) > 2 * PRINTED;
    });
    const cutThrough = isUnlike || isLettered(before, TOUCHING) || isLettered(after, TOUCHING);
    if (!cutThrough && !(isLettered(before, BESIDE) && isLettered(after, BESIDE))) {
      for (let n = 0; n < over; n++)
        between.set((from + n) % TURNS, [from - 1, from + over, (n + 0.5) / over]);
      continue;
    }
    const sides = [...before, ...after];
    let best = 0;
    let lowest = Infinity;
    for (let by = LEAST; by <= TURNS - LEAST; by++) {
      let cost = 0;
      for (let i = rim; i < RINGS && cost < lowest; i++) {
        // each as it differs from its own plain colour: the light is not the same all round
        const plainHere = median(sides.map((n) => grey[cell(n, i)]));
        const plainThere = median(sides.map((n) => grey[cell(n + by, i)]));
        for (const n of sides) {
          if (hidden[cell(n + by, i)]) cost += HIDDEN;
          cost += Math.abs(grey[cell(n, i)] - plainHere - grey[cell(n + by, i)] + plainThere);
        }
        for (let n = 0; n < over; n++) {
          if (hidden[cell(n + by, i)]) cost += HIDDEN;
          cost += PLAIN * Math.abs(grey[cell(n + by, i)] - plainThere);
        }
      }
      if (cost < lowest) [best, lowest] = [by, cost];
    }
    for (let n = 0; n < over; n++) stands[(from + n) % TURNS] = best;
    for (let i = rim; i < RINGS; i++)
      for (let c = 0; c < 3; c++) {
        const lighter = (n: number) => colour[cell(n, i) * 3 + c] - colour[cell(n + best, i) * 3 + c];
        const [a, b] = [before, after].map((side) => {
          const by = median(side.map(lighter));
          return Math.abs(by) < LIT ? by : 0;
        });
        for (let n = 0; n < over; n++) light[cell(n, i) * 3 + c] = a + ((b - a) * (n + 0.5)) / over;
      }
  }

  // --- the wheel, each of its pixels from four places in the photo
  const out = new Uint8ClampedArray(size * size * 4);
  const half = size / 2;
  const c = Math.cos(way[0]);
  const s = Math.sin(way[0]);
  const sum = new Float32Array(4);
  const mixed = new Float32Array(4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x + 0.5 - half, y + 0.5 - half) > half + 1) continue;
      sum.fill(0);
      for (let n = 0; n < 4; n++) {
        const u = (x + (n & 1 ? 0.75 : 0.25) - half) / half;
        const v = (y + (n & 2 ? 0.75 : 0.25) - half) / half;
        const r = Math.hypot(u, v);
        const inside = Math.min(1, Math.max(0, (1 - r) * half + 0.5)) / 4;
        if (inside === 0) continue;
        if (!isHidden(u, v)) look(u, v);
        else if (r < ringAt(rim) - 0.01) look(c * u - s * v + way[1], s * u + c * v + way[2]);
        else if (between.has(Math.floor(turnsFrom(0, u, v) * TURNS) % TURNS)) {
          const [a, b, share] = between.get(Math.floor(turnsFrom(0, u, v) * TURNS) % TURNS)!;
          mixed.fill(0);
          for (let m = 0; m < 3; m++)
            for (const [t, part] of [
              [a - m, 1 - share],
              [b + m, share],
            ]) {
              look(cosOf(t) * r, sinOf(t) * r);
              for (let q = 0; q < 4; q++) mixed[q] += (got[q] * part) / 3;
            }
          got.set(mixed);
        } else {
          const t = Math.floor(turnsFrom(0, u, v) * TURNS) % TURNS;
          const by = (2 * Math.PI * stands[t]) / TURNS;
          look(Math.cos(by) * u - Math.sin(by) * v, Math.sin(by) * u + Math.cos(by) * v);
          const i = Math.round(((Math.min(TO, r) - FROM) / (TO - FROM)) * (RINGS - 1));
          const o = (t * RINGS + Math.max(rim, i)) * 3;
          for (let m = 0; m < 3; m++) got[m] = Math.max(0, got[m] + (light[o + m] * got[3]) / 255);
        }
        for (let m = 0; m < 4; m++) sum[m] += got[m] * inside;
      }
      if (sum[3] < 1) continue;
      const o = (y * size + x) * 4;
      for (let m = 0; m < 3; m++) out[o + m] = (sum[m] * 255) / sum[3];
      out[o + 3] = sum[3];
    }
  return { size, px: out };
}
