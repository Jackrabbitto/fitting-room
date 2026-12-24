import { beforeAll, describe, expect, it } from 'vitest';
import {
  flatGround,
  prepareSwap,
  RIM_EDGE_RADIUS_MM,
  studyBike,
  toGray,
  toRound,
  wholeWheel,
  type BikeStudy,
  type RimWheel,
  type SwapLayer,
} from '../src/index.ts';
import { CALIPER, COLOUR, colourSegmenter, RIM_DEPTH, scene, SCENE, type Scene } from './support/scene.ts';

/*
 * A bike as its maker pictures it: side on, on a ground of one flat colour. What lies behind its wheels is
 * known there, so an old wheel leaves nothing of itself behind. And one of its wheels by itself, for a list.
 */

const { W, H, wheelbase } = SCENE;
const study = (s: Scene) => {
  const g = toGray(s.px, W, H);
  return studyBike(s.px, W, H, { g, W, H, k: 1 }, s.bike, colourSegmenter(), { wheelbaseMm: wheelbase });
};
const front = ({ bike, measure }: BikeStudy): { wheel: RimWheel; k: number } => {
  const { shape, inner } = bike.right;
  const { edge, pxPerMm } = measure.right;
  return { wheel: { shape, cx: inner.cx, cy: inner.cy, inner: inner.r, edge }, k: pxPerMm };
};

describe('the ground a bike is pictured on', () => {
  it('is known where it is of one flat colour', () => {
    expect(flatGround(scene().px, W, H)).toEqual([...COLOUR.wall]);
    // a picture that was packed small is a level or two out here and there
    const packed = new Uint8ClampedArray(scene().px);
    for (let i = 0; i < packed.length; i += 4 * 7) packed[i] += 2;
    expect(flatGround(packed, W, H)).toEqual([...COLOUR.wall]);
  });

  it('is not where a photo was taken anywhere at all', () => {
    for (const taken of [{ gravel: true }, { hedge: true }, { lawn: true }])
      expect(flatGround(scene(false, undefined, SCENE, taken).px, W, H), JSON.stringify(taken)).toBeNull();
    // a plain wall, darker towards one side as walls are
    const { px } = scene();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) px[(y * W + x) * 4 + c] -= (20 * x) / W;
    expect(flatGround(px, W, H)).toBeNull();
  });
});

describe('a wheel taken off a bike on such a ground', () => {
  const drawn = scene(false, undefined, SCENE, { caliper: true });
  let layer: SwapLayer;
  let mm: (i: number) => { x: number; y: number; out: number };
  beforeAll(async () => {
    const seen = await study(drawn);
    const { wheel, k } = front(seen);
    layer = prepareSwap(drawn.px, W, H, wheel, k, seen.front.front, flatGround(drawn.px, W, H));
    const m = toRound(wheel.shape);
    mm = (i) => {
      const dx = layer.x0 + (i % layer.w) + 0.5 - wheel.cx;
      const dy = layer.y0 + Math.floor(i / layer.w) + 0.5 - wheel.cy;
      const [x, y] = [(m.a * dx + m.b * dy) / k, (m.c * dx + m.d * dy) / k];
      return { x, y: -y, out: Math.hypot(x, y) };
    };
  });
  /** Whether a place is at the caliper, or so near it that its edge is there. */
  const atCaliper = ({ x, y }: { x: number; y: number }, by: number) =>
    Math.abs(x - CALIPER.x) < CALIPER.wide + by && Math.abs(y - CALIPER.y) < CALIPER.high + by;

  it('leaves the bare ground, to the pixel', () => {
    let clear = 0;
    let left = 0;
    // the fork's own soft edge is a pixel or two beside it
    const { front, w } = layer;
    const byFork = (i: number) =>
      [0, 1, 2, w, 2 * w, w + 1, w - 1].some((d) => front[i + d] > 0 || front[i - d] > 0);
    for (let i = 0; i < layer.w * layer.h; i++) {
      const at = mm(i);
      if (at.out < 45 || at.out > RIM_EDGE_RADIUS_MM - 3 || atCaliper(at, 14) || byFork(i)) continue;
      clear++;
      if ([0, 1, 2].some((c) => Math.abs(layer.bare[i * 4 + c] - COLOUR.wall[c]) > 1)) left++;
    }
    expect(clear).toBeGreaterThan(100_000);
    expect(left).toBe(0);
  });

  it('and what was to be seen between its spokes', () => {
    let there = 0;
    let kept = 0;
    for (let i = 0; i < layer.w * layer.h; i++) {
      if (layer.front[i] || !atCaliper(mm(i), -3)) continue;
      there++;
      if ([0, 1, 2].every((c) => Math.abs(layer.bare[i * 4 + c] - COLOUR.caliper[c]) < 40)) kept++;
    }
    expect(there).toBeGreaterThan(1000);
    expect(kept / there).toBeGreaterThan(0.93);
  });
});

describe('one of the bike’s own wheels by itself', () => {
  const SIZE = 300;
  const drawn = scene();
  let px: Uint8ClampedArray;
  beforeAll(async () => {
    const seen = await study(drawn);
    ({ px } = wholeWheel({ px: drawn.px, W, H }, front(seen).wheel, seen.front.front, SIZE));
  });
  /** What is at a direction, in turns, and so far out, in millimetres. */
  const at = (turn: number, out: number) => {
    const r = ((out / RIM_EDGE_RADIUS_MM) * SIZE) / 2;
    const x = Math.floor(SIZE / 2 + Math.cos(turn * 2 * Math.PI) * r);
    const y = Math.floor(SIZE / 2 + Math.sin(turn * 2 * Math.PI) * r);
    if (Math.min(x, y) < 0 || Math.max(x, y) >= SIZE) return [0, 0, 0, 0];
    return [...px.subarray((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 4)];
  };
  const isNear = (a: number[], b: readonly number[], by: number) =>
    b.every((v, c) => Math.abs(a[c] - v) < by);

  it('is round, as large as its picture, and has nothing round it', () => {
    for (let i = 0; i < 360; i++) {
      expect(at(i / 360, RIM_EDGE_RADIUS_MM + 5)[3], `outside, ${i}°`).toBe(0);
      expect(at(i / 360, RIM_EDGE_RADIUS_MM - 5)[3], `on the rim, ${i}°`).toBe(255);
      expect(isNear(at(i / 360, RIM_EDGE_RADIUS_MM - 6), COLOUR.rim, 30), `the rim’s edge, ${i}°`).toBe(true);
      expect(isNear(at(i / 360, RIM_EDGE_RADIUS_MM - RIM_DEPTH + 5), COLOUR.rim, 30), `its foot, ${i}°`).toBe(
        true,
      );
    }
  });

  it('is whole: the fork is gone, and the lettering and the spokes behind it are there', () => {
    let fork = 0;
    let ink = 0;
    for (let i = 0; i < SIZE * SIZE; i++) {
      const [r, g, b] = px.subarray(i * 4, i * 4 + 3);
      const out = (Math.hypot((i % SIZE) + 0.5 - SIZE / 2, Math.floor(i / SIZE) + 0.5 - SIZE / 2) * 2) / SIZE;
      if (r > 110 && r > 1.6 * g && r > 1.6 * b && out > 0.12) fork++;
      if (r > 190 && g > 190 && b > 190) ink++;
    }
    expect(fork).toBe(0);
    // three blocks round the rim, each 0.42 radians long and 24 mm wide
    const whole = 3 * 0.42 * (RIM_EDGE_RADIUS_MM - 24) * 24 * (SIZE / 2 / RIM_EDGE_RADIUS_MM) ** 2;
    expect(ink / whole).toBeGreaterThan(0.85);
    expect(ink / whole).toBeLessThan(1.1);
    // and as many spokes as were drawn cross a circle halfway in
    let crossed = 0;
    let was = false;
    for (let i = 0; i < 3600; i++) {
      const [r, g, b] = at(i / 3600, 200);
      const on = COLOUR.wall[0] + COLOUR.wall[1] + COLOUR.wall[2] - r - g - b > 60;
      if (on && !was) crossed++;
      was = on;
    }
    expect(crossed).toBeGreaterThanOrEqual(22);
    expect(crossed).toBeLessThanOrEqual(26);
  });
});
