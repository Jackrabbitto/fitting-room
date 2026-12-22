import { createRequire } from 'node:module';
import { createCanvas } from '@napi-rs/canvas';
import { beforeAll, describe, expect, it } from 'vitest';
import { ASPECT, drawSampleBike, type SampleContext } from '@fitting-room/sample-bike';
import * as core from '../src/index.ts';
import type { GrayImage, RingProfile, Wheel } from '../src/index.ts';
import { SIX_PHOTOS, makePhoto, type TestPhoto } from './support/photos.ts';
import { prng } from './support/prng.ts';

/*
 * The TypeScript core against the prototype it was ported from.
 *
 * Both are fed the same inputs and must give the same answers, to the last bit. While that
 * holds, any check the prototype passes, the port passes. This file goes when prototype/ goes.
 */

type Shared = Pick<
  typeof core,
  | 'RIM_EDGE_RADIUS_MM'
  | 'HUB_ZONE'
  | 'mmPerPx'
  | 'depthMm'
  | 'innerRadiusForDepth'
  | 'wheelbaseMm'
  | 'squareness'
  | 'sourceRadius'
  | 'buildWheelMap'
  | 'renderWheel'
  | 'toGray'
  | 'quarter'
  | 'halve'
  | 'peakIn'
  | 'coarseCentre'
  | 'mediumCentre'
  | 'settleCentre'
  | 'readRings'
  | 'refineEllipse'
  | 'fitBothWheels'
  | 'refitWheel'
  | 'snapRadius'
>;

/** The prototype's module. Its ringProfile takes its last three settings one by one. */
interface Prototype extends Shared {
  ringProfile(
    g: Float32Array,
    W: number,
    H: number,
    cx: number,
    cy: number,
    sx: number,
    rFrom: number,
    rTo: number,
    step: number,
    half: number,
    nA: number,
    a0?: number,
    a1?: number,
    signed?: boolean,
  ): RingProfile;
}

interface PrototypeSample {
  ASPECT: number;
  draw(
    ctx: SampleContext,
    W: number,
    H: number,
    opts?: { backdrop?: boolean },
  ): {
    rear: object;
    front: object;
    truth: { wheelbase: number; depth: number; pxPerMm: number };
  };
}

const require = createRequire(import.meta.url);
const proto = require('../../../prototype/app/core.js') as Prototype;
const protoSample = require('../../../prototype/app/sample.js') as PrototypeSample;

/** Where two arrays first differ, or -1 when they are the same. */
function firstDifference(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length) return Math.min(a.length, b.length);
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return i;
  return -1;
}

describe('the port gives the prototype’s answers exactly', () => {
  let photos: TestPhoto[];
  let grays: Float32Array[];
  let quarters: GrayImage[];

  beforeAll(async () => {
    photos = await Promise.all(SIX_PHOTOS.map((spec) => makePhoto(spec)));
    grays = photos.map((p) => core.toGray(p.rgba, p.W, p.H));
    quarters = photos.map((p, i) => core.quarter(grays[i], p.W, p.H));
  });

  const wheelOf = (photo: TestPhoto, which: 'rear' | 'front'): Wheel => ({
    cx: photo.truth[which].cx,
    cy: photo.truth[which].cy,
    sx: photo.truth.sx,
    ro: photo.truth[which].ro,
    ri0: photo.truth[which].ri0,
    rf: photo.truth[which].ro * core.HUB_ZONE,
  });

  it('the ruler’s constants', () => {
    expect(core.RIM_EDGE_RADIUS_MM).toBe(proto.RIM_EDGE_RADIUS_MM);
    expect(core.HUB_ZONE).toBe(proto.HUB_ZONE);
  });

  it('the ruler', () => {
    const rand = prng(7);
    for (let n = 0; n < 500; n++) {
      const rear = { cx: rand() * 2000, cy: rand() * 1500, sx: 0.85 + rand() * 0.3, ro: 50 + rand() * 600 };
      const front = { cx: rand() * 2000, cy: rand() * 1500, sx: 0.85 + rand() * 0.3, ro: 50 + rand() * 600 };
      const ri = rear.ro * rand();
      const mm = rand() * 120;
      expect(core.mmPerPx(rear)).toBe(proto.mmPerPx(rear));
      expect(core.depthMm(rear, ri)).toBe(proto.depthMm(rear, ri));
      expect(core.innerRadiusForDepth(rear, mm)).toBe(proto.innerRadiusForDepth(rear, mm));
      expect(core.wheelbaseMm(rear, front)).toBe(proto.wheelbaseMm(rear, front));
      expect(core.squareness(rear, front)).toBe(proto.squareness(rear, front));
    }
  });

  it('the morph mapping', () => {
    const rand = prng(8);
    for (let n = 0; n < 5000; n++) {
      const ro = 100 + rand() * 500;
      const rf = ro * 0.4;
      const ri0 = rf + 6 + rand() * (ro - rf - 8);
      const ri1 = rf + 6 + rand() * (ro - rf - 8);
      const r = rand() * ro * 1.2;
      expect(core.sourceRadius(r, ro, ri0, ri1, rf)).toBe(proto.sourceRadius(r, ro, ri0, ri1, rf));
    }
  });

  it('the wheel map', () => {
    const wheels = [
      wheelOf(photos[0], 'rear'),
      wheelOf(photos[4], 'front'), // 6% narrow
      wheelOf(photos[5], 'rear'), // 4.5% short
      { cx: 40.3, cy: 950.7, sx: 0.93, ro: 210, ri0: 180, rf: 84 }, // runs off two edges
    ];
    for (const w of wheels) {
      const a = core.buildWheelMap(1600, 1000, w);
      const b = proto.buildWheelMap(1600, 1000, w);
      expect([a.n, a.x0, a.y0, a.w, a.h]).toEqual([b.n, b.x0, b.y0, b.w, b.h]);
      expect(firstDifference(a.idx, b.idx)).toBe(-1);
      expect(firstDifference(a.rad, b.rad)).toBe(-1);
      expect(firstDifference(a.dx, b.dx)).toBe(-1);
      expect(firstDifference(a.dy, b.dy)).toBe(-1);
    }
  });

  it('the redrawn wheels, pixel for pixel', () => {
    for (const index of [0, 2, 4, 5]) {
      const photo = photos[index];
      for (const mm of [20, 45, 62, 90]) {
        const a = new Uint8ClampedArray(photo.rgba);
        const b = new Uint8ClampedArray(photo.rgba);
        for (const which of ['rear', 'front'] as const) {
          const w = wheelOf(photo, which);
          const ri1 = core.innerRadiusForDepth(w, mm);
          core.renderWheel(photo.rgba, a, photo.W, photo.H, core.buildWheelMap(photo.W, photo.H, w), w, ri1);
          proto.renderWheel(
            photo.rgba,
            b,
            photo.W,
            photo.H,
            proto.buildWheelMap(photo.W, photo.H, w),
            w,
            ri1,
          );
        }
        expect(firstDifference(a, b), `photo ${index + 1}, ${mm} mm`).toBe(-1);
      }
    }
  });

  it('the greyscale copies', () => {
    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      const g = proto.toGray(p.rgba, p.W, p.H);
      expect(firstDifference(grays[i], g)).toBe(-1);
      const q = proto.quarter(g, p.W, p.H);
      expect([quarters[i].W, quarters[i].H]).toEqual([q.W, q.H]);
      expect(firstDifference(quarters[i].g, q.g)).toBe(-1);
      const e8 = proto.halve(q);
      const mine = core.halve(quarters[i]);
      expect([mine.W, mine.H]).toEqual([e8.W, e8.H]);
      expect(firstDifference(mine.g, e8.g)).toBe(-1);
    }
  });

  it('the ring profiles and their peaks', () => {
    const rand = prng(9);
    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      const t = p.truth.rear;
      for (let n = 0; n < 6; n++) {
        const cx = t.cx + (rand() - 0.5) * 30;
        const cy = t.cy + (rand() - 0.5) * 30;
        const sx = 0.9 + rand() * 0.2;
        const step = [0.5, 1][n % 2];
        const half = [1, 1.5][n % 2];
        const from = rand() * 6;
        const to = from + 0.9;
        const settings: [core.RingProfileOptions | undefined, [number?, number?, boolean?]][] = [
          [undefined, []],
          [{ signed: true }, [undefined, undefined, true]],
          [{ from, to }, [from, to]],
        ];
        for (const [opts, tail] of settings) {
          const a = core.ringProfile(grays[i], p.W, p.H, cx, cy, sx, 150, 330, step, half, 96, opts);
          const b = proto.ringProfile(grays[i], p.W, p.H, cx, cy, sx, 150, 330, step, half, 96, ...tail);
          expect([a.rFrom, a.step]).toEqual([b.rFrom, b.step]);
          expect(firstDifference(a.E, b.E)).toBe(-1);
          expect(core.peakIn(a, 200, 300)).toEqual(proto.peakIn(b, 200, 300));
          expect(core.peakIn(a, 400, 500)).toEqual(proto.peakIn(b, 400, 500));
        }
      }
    }
  });

  it('each step of the wheel finder', () => {
    for (const index of [0, 3, 5]) {
      const p = photos[index];
      const g = grays[index];
      const q = quarters[index];
      const e8 = core.halve(q);
      const t = p.truth;
      const tap = { x: t.rear.cx + 37, y: t.rear.cy - 52 };

      const coarse = core.coarseCentre(e8, tap.x, tap.y, t.hubGapPx);
      expect(coarse).toEqual(proto.coarseCentre(e8, tap.x, tap.y, t.hubGapPx));
      const medium = core.mediumCentre(q, coarse);
      expect(medium).toEqual(proto.mediumCentre(q, coarse));
      const fine = core.refineEllipse(g, p.W, p.H, medium);
      expect(fine).toEqual(proto.refineEllipse(g, p.W, p.H, medium));
      const steps = [
        [2, 1],
        [1, 0.5],
      ] as const;
      const settled = core.settleCentre(g, p.W, p.H, fine.cx, fine.cy, fine.sx, fine.r, steps);
      expect(settled).toEqual(proto.settleCentre(g, p.W, p.H, fine.cx, fine.cy, fine.sx, fine.r, steps));
      const read = core.readRings(g, p.W, p.H, settled.cx, settled.cy, t.hubGapPx, fine.sx);
      expect(read).toEqual(proto.readRings(g, p.W, p.H, settled.cx, settled.cy, t.hubGapPx, fine.sx));

      // after a hand adjustment
      const sx = fine.sx * 1.01;
      expect(core.refitWheel(g, p.W, p.H, read, t.hubGapPx, sx)).toEqual(
        proto.refitWheel(g, p.W, p.H, read, t.hubGapPx, sx),
      );
      expect(core.snapRadius(g, p.W, p.H, read, read.ro + 3, 9)).toBe(
        proto.snapRadius(g, p.W, p.H, read, read.ro + 3, 9),
      );
      expect(core.snapRadius(g, p.W, p.H, read, read.ri0 - 2, 9)).toBe(
        proto.snapRadius(g, p.W, p.H, read, read.ri0 - 2, 9),
      );
    }
  });

  it('the whole ruler step, on all six photos', () => {
    const rand = prng(10);
    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      const t = p.truth;
      const misses: [number, number, number, number][] = [
        [0, 0, 0, 0],
        [0.1, 0.02, -0.07, 0.09],
        [(rand() - 0.5) * 0.16, (rand() - 0.5) * 0.16, (rand() - 0.5) * 0.16, (rand() - 0.5) * 0.16],
      ];
      for (const [ax, ay, bx, by] of misses) {
        const a = { x: t.rear.cx + ax * t.hubGapPx, y: t.rear.cy + ay * t.hubGapPx };
        const b = { x: t.front.cx + bx * t.hubGapPx, y: t.front.cy + by * t.hubGapPx };
        expect(core.fitBothWheels(grays[i], p.W, p.H, quarters[i], a, b), `photo ${i + 1}`).toEqual(
          proto.fitBothWheels(grays[i], p.W, p.H, quarters[i], a, b),
        );
      }
    }
  });
});

describe('the sample bike is the prototype’s drawing', () => {
  it('pixel for pixel, with the same wheels', () => {
    expect(ASPECT).toBe(protoSample.ASPECT);
    for (const [W, H] of [
      [1600, 1000],
      [800, 500],
    ]) {
      const mine = createCanvas(W, H).getContext('2d');
      const theirs = createCanvas(W, H).getContext('2d');
      const a = drawSampleBike(mine as unknown as SampleContext, W, H);
      const b = protoSample.draw(theirs as unknown as SampleContext, W, H);
      expect(firstDifference(mine.getImageData(0, 0, W, H).data, theirs.getImageData(0, 0, W, H).data)).toBe(
        -1,
      );
      expect(a.rear).toEqual(b.rear);
      expect(a.front).toEqual(b.front);
      expect([a.truth.wheelbaseMm, a.truth.rearDepthMm, a.truth.frontDepthMm, a.truth.pxPerMm]).toEqual([
        b.truth.wheelbase,
        b.truth.depth,
        b.truth.depth,
        b.truth.pxPerMm,
      ]);
    }
  });

  it('pixel for pixel, drawn over a backdrop that is already there', () => {
    const W = 1600;
    const H = 1000;
    const mine = createCanvas(W, H).getContext('2d');
    const theirs = createCanvas(W, H).getContext('2d');
    for (const ctx of [mine, theirs]) {
      ctx.fillStyle = '#7a5548';
      ctx.fillRect(0, 0, W, H);
    }
    drawSampleBike(mine as unknown as SampleContext, W, H, { backdrop: false });
    protoSample.draw(theirs as unknown as SampleContext, W, H, { backdrop: false });
    expect(firstDifference(mine.getImageData(0, 0, W, H).data, theirs.getImageData(0, 0, W, H).data)).toBe(
      -1,
    );
  });
});
