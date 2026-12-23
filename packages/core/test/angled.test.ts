import { beforeAll, describe, expect, it } from 'vitest';
import { turned, type Turned } from '@fitting-room/sample-bike/turned';
import {
  measureBike,
  prepareSwap,
  quarter,
  readAngled,
  readBike,
  RIM_EDGE_RADIUS_MM,
  studyBike,
  toGray,
  toRound,
  type BikeReading,
  type BikeStudy,
  type WheelReading,
} from '../src/index.ts';
import { colourSegmenter, RIM_DEPTH, scene, SCENE, TYRE_MM } from './support/scene.ts';

/*
 * A bike photographed from well round to one side: leaning on a tree, say, with the front wheel
 * nearer the camera, leaves in front of one wheel and the other running out of the picture.
 *
 * The quick reader knows wheels of much the same size, seen nearly square-on. This is the other one.
 */

const W = 1240;
const H = 1000;
const LEAF = [104, 178, 52];
const FLAT = { W: 1760, H: 1100 };
const flat = scene(false, { q: 1, phi: 0 }, FLAT);
const hub = (name: 'rear' | 'front'): [number, number] => [
  (FLAT.W - SCENE.wheelbase * SCENE.pxPerMm) / 2 + (name === 'front' ? SCENE.wheelbase * SCENE.pxPerMm : 0),
  560,
];

interface Photo extends Turned {
  /** 1 wherever a leaf is. */
  leaf: Uint8Array;
}

/** The drawn bike from one side, with leaves laid over it: each an oval, in photo pixels. */
function photograph(
  yawDeg: number,
  leaves: readonly (readonly [number, number, number, number])[] = [],
  at: readonly [number, number] = [W / 2, H / 2],
): Photo {
  const seen = turned({ px: flat.px, ...FLAT }, { yawDeg, distance: 1.5, W, H, zoom: 1.05, at });
  const leaf = new Uint8Array(W * H);
  for (const [cx, cy, a, b] of leaves)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 < 1) {
          const o = (y * W + x) * 4;
          leaf[y * W + x] = 1;
          for (let c = 0; c < 3; c++) seen.px[o + c] = LEAF[c];
        }
  return { ...seen, leaf };
}

/** Where a circle about a hub comes in the photo, as points. */
const circle = (photo: Turned, name: 'rear' | 'front', mm: number) =>
  Array.from({ length: 72 }, (_, i) => {
    const [x, y] = hub(name);
    const th = (i * Math.PI) / 36;
    return photo.toPhoto(x + Math.cos(th) * mm * SCENE.pxPerMm, y + Math.sin(th) * mm * SCENE.pxPerMm);
  });

/** How far a ring as read lies from where it is drawn, on average, as a share of its size. */
function astray(wheel: WheelReading, ring: { cx: number; cy: number; r: number }, truth: [number, number][]) {
  const m = toRound(wheel.shape);
  const off = truth.map(([x, y]) => {
    const dx = x - ring.cx;
    const dy = y - ring.cy;
    return Math.abs(Math.hypot(m.a * dx + m.b * dy, m.c * dx + m.d * dy) - ring.r);
  });
  return off.reduce((t, d) => t + d, 0) / off.length / ring.r;
}

function expectRead(photo: Turned, bike: BikeReading | null, within = 0.02) {
  expect(bike).not.toBeNull();
  for (const [name, wheel] of [
    ['rear', bike!.left],
    ['front', bike!.right],
  ] as const) {
    expect(astray(wheel, wheel.tyre!, circle(photo, name, TYRE_MM))).toBeLessThan(within);
    expect(astray(wheel, wheel.inner, circle(photo, name, RIM_EDGE_RADIUS_MM - RIM_DEPTH))).toBeLessThan(
      within,
    );
  }
}

const middle = (photo: Turned, name: 'rear' | 'front') => {
  const [x, y] = photo.toPhoto(...hub(name));
  return { x, y };
};

describe('a bike photographed from an angle', () => {
  it('is more than the quick reader can make out', () => {
    const photo = photograph(50);
    const g = toGray(photo.px, W, H);
    const quick = readBike(g, W, H, quarter(g, W, H), 4);
    // it may come back with something, but not with the front wheel's edge
    const edge = circle(photo, 'front', TYRE_MM);
    expect(quick === null || astray(quick.right, quick.right.tyre!, edge) > 0.02).toBe(true);
  });

  for (const yaw of [32, 45, 56])
    it(`has both wheels found, with no help, from ${yaw} degrees round`, async () => {
      const photo = photograph(yaw);
      expectRead(photo, await readAngled(photo.px, W, H, colourSegmenter()));
    });

  it('has them found with leaves over one wheel and the other half out of the picture', async () => {
    const plain = photograph(48, [], [W / 2 + 90, H / 2]);
    const [x, y] = plain.toPhoto(...hub('rear'));
    const photo = photograph(
      48,
      [
        [x - 150, y + 170, 70, 46],
        [x - 60, y + 270, 90, 50],
        [x + 40, y - 270, 46, 60],
      ],
      [W / 2 + 90, H / 2],
    );
    // the front tyre's leading edge is past the picture's own
    expect(Math.max(...circle(photo, 'front', TYRE_MM).map(([px]) => px))).toBeGreaterThan(W + 20);
    expectRead(photo, await readAngled(photo.px, W, H, colourSegmenter()), 0.03);
  });

  it('has them found where the rider taps, near enough', async () => {
    const photo = photograph(50);
    const near = (['rear', 'front'] as const).map((name) => {
      const at = middle(photo, name);
      return { x: at.x + 22, y: at.y - 17 };
    });
    expectRead(photo, await readAngled(photo.px, W, H, colourSegmenter(), { near }));
  });

  it('is not made up where there is no bike', async () => {
    const px = new Uint8ClampedArray(W * H * 4).fill(255);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = 120 + 60 * Math.sin(x / 37) * Math.cos(y / 53) + (y > 700 ? -40 : 0);
        for (let c = 0; c < 3; c++) px[(y * W + x) * 4 + c] = v;
      }
    expect(await readAngled(px, W, H, colourSegmenter())).toBeNull();
  });

  it('says how far along it is, and only ever further', async () => {
    const photo = photograph(45);
    const steps: number[] = [];
    await readAngled(photo.px, W, H, colourSegmenter(), { step: (share) => steps.push(share) });
    expect(steps.length).toBeGreaterThan(2);
    expect(steps.every((s, i) => s <= 1 && (i === 0 || s >= steps[i - 1]))).toBe(true);
  });
});

describe('what the wheels of such a photo are worth as a ruler', () => {
  let photo: Photo;
  let study: BikeStudy;
  beforeAll(async () => {
    const plain = photograph(48);
    const [x, y] = plain.toPhoto(...hub('rear'));
    photo = photograph(48, [[x - 150, y + 170, 70, 46]]);
    const seg = colourSegmenter();
    const first = await readAngled(photo.px, W, H, seg);
    const g = toGray(photo.px, W, H);
    study = await studyBike(photo.px, W, H, { g, W, H, k: 1 }, first!, seg);
  });

  it('is known to be taken from an angle, and the distance between hubs is not relied on', () => {
    expect(study.measure.angled).toBe(true);
    const plain = measureBike(study.bike);
    const told = measureBike(study.bike, { wheelbaseMm: 700 });
    expect(told.left.pxPerMm).toBe(plain.left.pxPerMm);
  });

  it('gives each wheel its own scale: the near one is bigger, and both rims read true', () => {
    const { left, right } = study.measure;
    expect(right.pxPerMm / left.pxPerMm).toBeGreaterThan(1.2);
    expect(Math.abs(left.rimDepthMm - RIM_DEPTH)).toBeLessThan(5);
    expect(Math.abs(right.rimDepthMm - RIM_DEPTH)).toBeLessThan(5);
  });

  it('keeps the leaf in front of the wheel, and the rim’s own lettering out of it', () => {
    const { rear } = study.front;
    let leaf = 0;
    let kept = 0;
    let rim = 0;
    let taken = 0;
    const wheel = study.bike.left;
    const m = toRound(wheel.shape);
    for (let j = 0; j < rear.h; j++)
      for (let i = 0; i < rear.w; i++) {
        const x = rear.x0 + i;
        const y = rear.y0 + j;
        const dx = x + 0.5 - wheel.inner.cx;
        const dy = y + 0.5 - wheel.inner.cy;
        const r = Math.hypot(m.a * dx + m.b * dy, m.c * dx + m.d * dy);
        if (r < wheel.inner.r * 1.02 || r > wheel.tyre!.r * 0.98) continue;
        const on = rear.a[j * rear.w + i] > 127;
        if (photo.leaf[y * W + x]) {
          leaf++;
          if (on) kept++;
        } else if (dx < -20 || dy < -20) {
          // clear of the bike, which is all to the right of the hub and below
          rim++;
          if (on) taken++;
        }
      }
    expect(leaf).toBeGreaterThan(400);
    expect(kept / leaf).toBeGreaterThan(0.93);
    expect(taken / rim).toBeLessThan(0.12);
  });

  it('is enough to take the old wheels out', () => {
    for (const side of ['left', 'right'] as const) {
      const w = study.bike[side];
      const m = study.measure[side];
      const layer = prepareSwap(
        photo.px,
        W,
        H,
        { shape: w.shape, cx: w.inner.cx, cy: w.inner.cy, inner: w.inner.r, edge: m.edge },
        m.pxPerMm,
        study.front[side === 'left' ? 'rear' : 'front'],
      );
      expect(layer.holes).toBe(24);
      expect(layer.spokes).toBeGreaterThan(20);
    }
  });
});
