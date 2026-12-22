import { beforeAll, describe, expect, it } from 'vitest';
import {
  depthMm,
  fitBothWheels,
  quarter,
  toGray,
  wheelbaseMm,
  type BikeFit,
  type GrayImage,
} from '../../src/index.ts';
import { SIX_PHOTOS, makePhoto, type TestPhoto } from '../support/photos.ts';
import { prng } from '../support/prng.ts';

/*
 * The prototype's wheel-finder check, carried over: on six generated photos, from 16 fixed and
 * 60 random pairs of taps each (96 and 360 in all), every fit must land within 2 pixels on
 * centre, 2.5 mm on rim depth and 1% on wheelbase.
 *
 * One file per photo runs these, so the photos are checked side by side.
 */

/** How close a fit has to land. */
export const TOLERANCE = { centrePx: 2, depthMm: 2.5, wheelbasePct: 1, squeeze: 0.01 };

/** How far off a tap may be, as a share of the distance between the hubs. */
export const MAX_TAP_MISS = 0.12;

export const RANDOM_PAIRS = 60;

type Miss = readonly [dx: number, dy: number];

/**
 * Sixteen fixed pairs of misses, as shares of the hub gap: each tap 6% or 12% off along one of
 * the four axes, with both taps off the same way, then off opposite ways.
 */
export function fixedMisses(): [Miss, Miss][] {
  const one: Miss[] = [];
  for (const m of [MAX_TAP_MISS / 2, MAX_TAP_MISS]) {
    for (const [x, y] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      one.push([x * m, y * m]);
    }
  }
  return [...one.map((o): [Miss, Miss] => [o, o]), ...one.map((o): [Miss, Miss] => [o, [-o[0], -o[1]]])];
}

/** Random pairs of misses, anywhere within the allowed distance of each hub. */
export function randomMisses(n: number, seed: number): [Miss, Miss][] {
  const rand = prng(seed);
  const one = (): Miss => {
    const a = rand() * 2 * Math.PI;
    const r = rand() * MAX_TAP_MISS;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  return Array.from({ length: n }, (): [Miss, Miss] => [one(), one()]);
}

export interface Prepared {
  photo: TestPhoto;
  gray: Float32Array;
  quarter: GrayImage;
}

export async function prepare(index: number): Promise<Prepared> {
  const photo = await makePhoto(SIX_PHOTOS[index]);
  const gray = toGray(photo.rgba, photo.W, photo.H);
  return { photo, gray, quarter: quarter(gray, photo.W, photo.H) };
}

export function fitWithMisses(p: Prepared, rear: Miss, front: Miss): BikeFit {
  const t = p.photo.truth;
  const gap = t.hubGapPx;
  return fitBothWheels(
    p.gray,
    p.photo.W,
    p.photo.H,
    p.quarter,
    { x: t.rear.cx + rear[0] * gap, y: t.rear.cy + rear[1] * gap },
    { x: t.front.cx + front[0] * gap, y: t.front.cy + front[1] * gap },
  );
}

export interface FitErrors {
  centrePx: number;
  depthMm: number;
  wheelbasePct: number;
  squeeze: number;
  sure: boolean;
}

/** How far a fit landed from the truth the photo was drawn from: the worse of its two wheels. */
export function errorsOf(fit: BikeFit, photo: TestPhoto): FitErrors {
  const t = photo.truth;
  return {
    centrePx: Math.max(
      Math.hypot(fit.rear.cx - t.rear.cx, fit.rear.cy - t.rear.cy),
      Math.hypot(fit.front.cx - t.front.cx, fit.front.cy - t.front.cy),
    ),
    depthMm: Math.max(
      Math.abs(depthMm(fit.rear, fit.rear.ri0) - t.rearDepthMm),
      Math.abs(depthMm(fit.front, fit.front.ri0) - t.frontDepthMm),
    ),
    wheelbasePct: Math.abs(wheelbaseMm(fit.rear, fit.front) / t.wheelbaseMm - 1) * 100,
    squeeze: Math.abs(fit.sx - t.sx),
    sure: fit.rear.sure && fit.front.sure,
  };
}

/** Every pair of misses whose fit landed outside the tolerance, described for the report. */
export function failures(p: Prepared, pairs: [Miss, Miss][]): string[] {
  const out: string[] = [];
  for (const [rear, front] of pairs) {
    const e = errorsOf(fitWithMisses(p, rear, front), p.photo);
    const bad =
      e.centrePx > TOLERANCE.centrePx ||
      e.depthMm > TOLERANCE.depthMm ||
      e.wheelbasePct > TOLERANCE.wheelbasePct ||
      e.squeeze > TOLERANCE.squeeze ||
      !e.sure;
    if (bad) {
      const pct = (m: Miss) => `(${(m[0] * 100).toFixed(1)}%, ${(m[1] * 100).toFixed(1)}%)`;
      out.push(
        `taps off by ${pct(rear)} and ${pct(front)}: centre ${e.centrePx.toFixed(2)} px, ` +
          `depth ${e.depthMm.toFixed(2)} mm, wheelbase ${e.wheelbasePct.toFixed(2)}%, ` +
          `squeeze ${e.squeeze.toFixed(4)}, sure ${e.sure}`,
      );
    }
  }
  return out;
}

/** The checks for one of the six photos. */
export function finderChecks(index: number): void {
  describe(`wheel finder on photo ${index + 1}: ${SIX_PHOTOS[index].name}`, () => {
    let p: Prepared;
    beforeAll(async () => {
      p = await prepare(index);
    });

    it('measures both wheels from taps on the hubs', () => {
      expect(
        failures(p, [
          [
            [0, 0],
            [0, 0],
          ],
        ]),
      ).toEqual([]);
    });

    it('measures both wheels from 16 fixed pairs of taps, up to 12% of the hub gap off', () => {
      const pairs = fixedMisses();
      expect(pairs).toHaveLength(16);
      expect(failures(p, pairs)).toEqual([]);
    });

    it(`measures both wheels from ${RANDOM_PAIRS} random pairs of taps, up to 12% off`, () => {
      expect(failures(p, randomMisses(RANDOM_PAIRS, 1000 + index))).toEqual([]);
    });
  });
}
