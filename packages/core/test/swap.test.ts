import { beforeAll, describe, expect, it } from 'vitest';
import {
  measureBike,
  planeAt,
  prepareSwap,
  readyPicture,
  renderSwap,
  RIM_EDGE_RADIUS_MM,
  studyBike,
  toGray,
  toRound,
  unrolled,
  type BikeStudy,
  type RimWheel,
  type SwapLayer,
  type WheelPicture,
} from '../src/index.ts';
import {
  COLOUR,
  colourSegmenter,
  DOOR,
  RIM_DEPTH,
  scene,
  SCENE,
  TYRE_MM,
  type Scene,
} from './support/scene.ts';

const { W, H, pxPerMm, wheelbase } = SCENE;
const KNOWN = { wheelbaseMm: wheelbase };

const study = (s: Scene, facesLeft?: boolean) => {
  const g = toGray(s.px, W, H);
  return studyBike(s.px, W, H, { g, W, H, k: 1 }, s.bike, colourSegmenter(), KNOWN, facesLeft);
};

/** How far a pixel is from a wheel's centre, in millimetres in the bike's plane. */
const reach = (wheel: RimWheel, k: number, x: number, y: number) => {
  const m = toRound(wheel.shape);
  const dx = x + 0.5 - wheel.cx;
  const dy = y + 0.5 - wheel.cy;
  return Math.hypot(m.a * dx + m.b * dy, m.c * dx + m.d * dy) / k;
};

describe('the bike’s own plane', () => {
  const { bike } = scene();
  const measure = measureBike(bike, KNOWN);

  it('carries millimetres to the photo and back', () => {
    const plane = planeAt(bike.left, measure.left, bike.right, false);
    for (const [x, y] of [
      [0, 0],
      [403, -72],
      [-160, 340],
    ]) {
      const [u, v] = plane.fromPhoto(...plane.toPhoto(x, y));
      expect(u).toBeCloseTo(x, 6);
      expect(v).toBeCloseTo(y, 6);
    }
  });

  it('points forward from each wheel, and up', () => {
    const rear = planeAt(bike.left, measure.left, bike.right, false);
    const front = planeAt(bike.right, measure.right, bike.left, true);
    // the front hub is a wheelbase ahead of the rear one, whichever wheel it is told from
    const [x, y] = rear.fromPhoto(bike.right.inner.cx, bike.right.inner.cy);
    expect(x).toBeCloseTo(wheelbase, -1);
    expect(y).toBeCloseTo(0, 6);
    expect(front.fromPhoto(bike.left.inner.cx, bike.left.inner.cy)[0]).toBeCloseTo(-wheelbase, -1);
    expect(rear.toPhoto(0, 300)[1]).toBeLessThan(bike.left.inner.cy);
    expect(front.toPhoto(0, 300)[1]).toBeLessThan(bike.right.inner.cy);
  });
});

describe('what stands in front of the wheels', () => {
  const drawn = scene();
  let seen: BikeStudy;
  beforeAll(async () => {
    seen = await study(drawn);
  });

  it('finds every part, and which way the bike faces', () => {
    expect(seen.facesLeft).toBe(false);
    expect(seen.front.front.parts.map((p) => p.name)).toEqual(['fork']);
    expect(seen.front.rear.parts.map((p) => p.name).sort()).toEqual(
      [
        'cassette',
        'chainring and crank',
        'chainstay',
        'derailleur',
        'lower chain',
        'seat stay',
        'upper chain',
      ].sort(),
    );
  });

  for (const which of ['rear', 'front'] as const) {
    it(`covers what is in front of the ${which} rim, and little else`, () => {
      const f = seen.front[which];
      const side = which === 'rear' ? 'left' : 'right';
      const w = drawn.bike[side];
      const wheel = { shape: w.shape, cx: w.inner.cx, cy: w.inner.cy, inner: w.inner.r, edge: w.between[0] };
      let there = 0;
      let kept = 0;
      let clear = 0;
      let wrong = 0;
      for (let y = 0; y < f.h; y++) {
        for (let x = 0; x < f.w; x++) {
          const mm = reach(wheel, pxPerMm, f.x0 + x, f.y0 + y);
          if (mm < RIM_EDGE_RADIUS_MM - RIM_DEPTH - 25 || mm > RIM_EDGE_RADIUS_MM) continue;
          const held = f.a[y * f.w + x] > 127;
          if (drawn.front[(f.y0 + y) * W + f.x0 + x]) {
            there++;
            if (held) kept++;
          } else {
            clear++;
            if (held) wrong++;
          }
        }
      }
      expect(there).toBeGreaterThan(500);
      expect(kept / there).toBeGreaterThan(0.94);
      expect(wrong / clear).toBeLessThan(0.02);
    });
  }

  it('tells a bike pointing left by its chainstay', async () => {
    const left = await study(scene(true));
    expect(left.facesLeft).toBe(true);
    expect(left.front.front.parts.map((p) => p.name)).toEqual(['fork']);
    expect(left.front.rear.parts.map((p) => p.name)).toContain('chainstay');
    // and takes the rider's word for it when it is given
    const told = await study(drawn, false);
    expect(told.facesLeft).toBe(false);
  });

  it('is the same mask unrolled, for the depth slider', () => {
    const w = drawn.bike.right;
    const wheel: RimWheel = {
      shape: w.shape,
      cx: w.inner.cx,
      cy: w.inner.cy,
      inner: w.inner.r,
      edge: w.between[0],
    };
    const polar = unrolled(seen.front.front, wheel);
    const share = polar.a.reduce((t, v) => t + (v > 127 ? 1 : 0), 0) / polar.a.length;
    // a fork blade takes up a few percent of the way round
    expect(share).toBeGreaterThan(0.015);
    expect(share).toBeLessThan(0.08);
  });
});

describe('what is on a rim, touching neither of its edges', () => {
  const drawn = scene(false, undefined, SCENE, { shaded: true, badge: true, petal: true, fallen: true });
  let seen: BikeStudy;
  beforeAll(async () => {
    seen = await study(drawn);
  });
  /** How much of what was drawn in a colour over a wheel's rim counts as being in front of it. */
  const inFront = (which: 'rear' | 'front', name: 'badge' | 'petal') => {
    const f = seen.front[which];
    const w = drawn.bike[which === 'rear' ? 'left' : 'right'];
    const wheel = { shape: w.shape, cx: w.inner.cx, cy: w.inner.cy, inner: w.inner.r, edge: w.between[0] };
    let all = 0;
    let held = 0;
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const o = ((f.y0 + y) * W + f.x0 + x) * 4;
        if (COLOUR[name].some((v, c) => Math.abs(drawn.px[o + c] - v) > 12)) continue;
        if (reach(wheel, pxPerMm, f.x0 + x, f.y0 + y) > RIM_EDGE_RADIUS_MM) continue;
        all++;
        if (f.a[y * f.w + x] > 127) held++;
      }
    expect(all).toBeGreaterThan(300);
    return held / all;
  };

  it('is print where its colour is met nowhere else round the wheel, whatever its shape', () => {
    expect(inFront('rear', 'badge')).toBeLessThan(0.02);
    expect(inFront('front', 'badge')).toBeLessThan(0.02);
  });

  it('is in front of the wheel where there is more of its colour about: a petal among petals', () => {
    expect(inFront('rear', 'petal')).toBeGreaterThan(0.95);
  });
});

describe('a wheel’s outline, read again', () => {
  it('puts right a first reading that followed the wrong edges', async () => {
    const s = scene();
    const off = (w: (typeof s.bike)['left']) => ({
      ...w,
      shape: { q: w.shape.q + 0.02, phi: w.shape.phi - 0.2 },
      inner: { ...w.inner, cx: w.inner.cx + 3, r: w.inner.r - 9, support: 0.3 },
      tyre: w.tyre && { ...w.tyre, r: w.tyre.r + 4, support: 0.3 },
    });
    const wrong = { ...s, bike: { left: off(s.bike.left), right: off(s.bike.right) } };
    const seen = await study(wrong);
    expect(seen.sharpened).toEqual({ rear: true, front: true });
    for (const side of ['left', 'right'] as const) {
      const now = seen.bike[side];
      const truth = s.bike[side];
      expect(Math.abs(now.inner.r - truth.inner.r)).toBeLessThan(1);
      expect(Math.abs((now.tyre?.r ?? 0) - TYRE_MM * pxPerMm)).toBeLessThan(1);
      expect(Math.hypot(now.inner.cx - truth.inner.cx, now.inner.cy - truth.inner.cy)).toBeLessThan(1);
      expect(Math.abs(now.shape.q - truth.shape.q)).toBeLessThan(0.006);
    }
  });
});

describe('another wheel put in', () => {
  const drawn = scene();
  /** A maker's picture: a dark rim with a green band and a white mark, thin gold spokes, a hub. */
  const picture: WheelPicture = (() => {
    const w = 700;
    const px = new Uint8ClampedArray(w * w * 4);
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - 350;
        const dy = y + 0.5 - 350;
        const r = Math.hypot(dx, dy);
        const o = (y * w + x) * 4;
        const set = (a: number, b: number, c: number) => px.set([a, b, c, 255], o);
        if (r <= 340 && r >= 260) {
          if (r > 290 && r < 312) set(20, 200, 60);
          else if (dy < -260 && Math.abs(dx) < 40) set(240, 240, 240);
          else set(70, 70, 70);
        } else if (r < 260 && r > 30) {
          const turn = ((Math.atan2(dy, dx) / (Math.PI * 2)) * 12 + 12) % 1;
          if (Math.min(turn, 1 - turn) * ((Math.PI * 2 * r) / 12) < 1.6) set(230, 190, 40);
        } else if (r <= 30) set(10, 10, 10);
      }
    }
    return { w, h: w, px, cx: 350, cy: 350, rimOut: 340, rimIn: 260 };
  })();
  const ready = readyPicture(picture);
  let seen: BikeStudy;
  let layer: SwapLayer;
  let wheel: RimWheel;
  let k: number;
  const box = (depth: number) => {
    const out = new Uint8ClampedArray(layer.w * layer.h * 4);
    renderSwap(layer, ready, (RIM_EDGE_RADIUS_MM - depth) * k, out);
    return out;
  };
  beforeAll(async () => {
    seen = await study(drawn);
    const w = seen.bike.right;
    const m = seen.measure.right;
    k = m.pxPerMm;
    wheel = { shape: w.shape, cx: w.inner.cx, cy: w.inner.cy, inner: w.inner.r, edge: m.edge };
    layer = prepareSwap(drawn.px, W, H, wheel, k, seen.front.front);
  });

  it('reads the maker’s black and white off the rim', () => {
    expect(ready.black.every((v) => Math.abs(v - 70) < 3)).toBe(true);
    expect(ready.white.every((v) => v > 180)).toBe(true);
  });

  it('leaves a coloured rim its colour, instead of taking it for black', () => {
    const px = new Uint8ClampedArray(picture.px);
    for (let i = 0; i < px.length; i += 4) if (px[i] === 70 && px[i + 1] === 70) px.set([200, 40, 30], i);
    const red = readyPicture({ ...picture, px });
    expect(red.black.every((v) => v < 50)).toBe(true);
    const out = new Uint8ClampedArray(layer.w * layer.h * 4);
    renderSwap(layer, red, (RIM_EDGE_RADIUS_MM - 48) * k, out);
    const seenRed: number[][] = [];
    for (let i = 0; i < layer.w * layer.h; i++) {
      const mm = reach(wheel, k, layer.x0 + (i % layer.w), layer.y0 + Math.floor(i / layer.w));
      if (layer.front[i] === 0 && mm > 272 && mm < 280) seenRed.push([out[i * 4], out[i * 4 + 1]]);
    }
    seenRed.sort((a, b) => a[0] - b[0]);
    const [r, g] = seenRed[seenRed.length >> 1];
    expect(r).toBeGreaterThan(130);
    expect(g).toBeLessThan(80);
  });

  it('keeps what is in front of the wheel, and everything outside the rim, as photographed', () => {
    const out = box(70);
    let inFront = 0;
    let outside = 0;
    for (let y = 0; y < layer.h; y++) {
      for (let x = 0; x < layer.w; x++) {
        const i = y * layer.w + x;
        const mm = reach(wheel, k, layer.x0 + x, layer.y0 + y);
        const same = [0, 1, 2].every((c) => out[i * 4 + c] === layer.orig[i * 4 + c]);
        if (layer.front[i] === 255) {
          inFront++;
          expect(same).toBe(true);
        } else if (mm > RIM_EDGE_RADIUS_MM + 14) {
          outside++;
          expect(same).toBe(true);
        }
      }
    }
    expect(inFront).toBeGreaterThan(2000);
    expect(outside).toBeGreaterThan(2000);
  });

  for (const depth of [30, 48, 80]) {
    it(`draws its rim ${depth} mm deep, wherever the old rim ended`, () => {
      const out = box(depth);
      // brightness going out from the hub, averaged over directions clear of the fork
      const dark = new Map<number, number[]>();
      for (let y = 0; y < layer.h; y++) {
        for (let x = 0; x < layer.w; x++) {
          const i = y * layer.w + x;
          if (layer.front[i] > 0) continue;
          const mm = Math.round(reach(wheel, k, layer.x0 + x, layer.y0 + y));
          if (mm < 180 || mm > 312) continue;
          const at = dark.get(mm) ?? [];
          at.push(out[i * 4]);
          dark.set(mm, at);
        }
      }
      const mean = (mm: number) => {
        const v = dark.get(mm) ?? [];
        return v.reduce((t, n) => t + n, 0) / v.length;
      };
      const edge = RIM_EDGE_RADIUS_MM - depth;
      expect(mean(edge - 6)).toBeGreaterThan(140); // the wall, with thin spokes across it
      expect(mean(edge + 5)).toBeLessThan(80); // the new rim
    });
  }

  it('takes the old spokes and lettering out', () => {
    const near = (i: number, c: readonly number[], px: Uint8ClampedArray) =>
      c.every((v, q) => Math.abs(px[i * 4 + q] - v) < 26);
    let before = 0;
    let after = 0;
    let ink = 0;
    const out = box(48);
    for (let y = 0; y < layer.h; y++) {
      for (let x = 0; x < layer.w; x++) {
        const i = y * layer.w + x;
        if (layer.front[i] > 0) continue;
        const mm = reach(wheel, k, layer.x0 + x, layer.y0 + y);
        if (mm > 90 && mm < 262) {
          if (near(i, COLOUR.spoke, layer.orig)) before++;
          if (near(i, COLOUR.spoke, layer.bare)) after++;
        }
        // the picture's own white mark is on the upper part of the rim
        if (mm > 272 && mm < 312 && layer.y0 + y > wheel.cy && near(i, COLOUR.ink, out)) ink++;
      }
    }
    expect(before).toBeGreaterThan(1500);
    expect(after / before).toBeLessThan(0.06);
    expect(ink).toBe(0);
  });

  it('gives the new rim the old one’s black', () => {
    const out = box(48);
    const seenBlack: number[] = [];
    for (let y = 0; y < layer.h; y++) {
      for (let x = 0; x < layer.w; x++) {
        const i = y * layer.w + x;
        const mm = reach(wheel, k, layer.x0 + x, layer.y0 + y);
        // the plain inner part of the picture's rim
        if (layer.front[i] === 0 && mm > 272 && mm < 280) seenBlack.push(out[i * 4]);
      }
    }
    seenBlack.sort((a, b) => a - b);
    expect(Math.abs(seenBlack[seenBlack.length >> 1] - COLOUR.rim[0])).toBeLessThan(6);
  });
});

describe('an old wheel in front of a hedge', () => {
  const drawn = scene(false, undefined, SCENE, { hedge: true, valve: true });
  let seen: BikeStudy;
  beforeAll(async () => {
    seen = await study(drawn);
  });

  for (const [name, side] of [
    ['rear', 'left'],
    ['front', 'right'],
  ] as const)
    it(`has its spokes and its valve taken out, the ${name} one`, () => {
      const w = seen.bike[side];
      const m = seen.measure[side];
      const wheel = { shape: w.shape, cx: w.inner.cx, cy: w.inner.cy, inner: w.inner.r, edge: m.edge };
      const layer = prepareSwap(drawn.px, W, H, wheel, m.pxPerMm, seen.front[name]);
      const left = (c: readonly number[], from: number) => {
        const like = (i: number, px: Uint8ClampedArray) =>
          c.every((v, q) => Math.abs(px[i * 4 + q] - v) < 30);
        let before = 0;
        let after = 0;
        for (let i = 0; i < layer.w * layer.h; i++) {
          const mm = reach(wheel, m.pxPerMm, layer.x0 + (i % layer.w), layer.y0 + Math.floor(i / layer.w));
          if (layer.front[i] > 0 || mm < from || mm > 260) continue;
          if (like(i, layer.orig)) before++;
          if (like(i, layer.bare)) after++;
        }
        return { before, share: after / before };
      };
      expect(left(COLOUR.valve, 200).before).toBeGreaterThan(80);
      expect(left(COLOUR.valve, 200).share).toBeLessThan(0.05);
      expect(left(COLOUR.brass, 200).share).toBeLessThan(0.3);
      expect(left(COLOUR.spoke, 90).share).toBeLessThan(0.12);
    });
});

describe('a door behind the old spokes', () => {
  const drawn = scene(false, undefined, SCENE, { door: true });
  let seen: BikeStudy;
  beforeAll(async () => {
    seen = await study(drawn);
  });

  for (const [name, side] of [
    ['rear', 'left'],
    ['front', 'right'],
  ] as const)
    it(`keeps its edges straight and its seams whole once they are out, the ${name} ones`, () => {
      const w = seen.bike[side];
      const m = seen.measure[side];
      const wheel = { shape: w.shape, cx: w.inner.cx, cy: w.inner.cy, inner: w.inner.r, edge: m.edge };
      const layer = prepareSwap(drawn.px, W, H, wheel, m.pxPerMm, seen.front[name]);
      const round = toRound(wheel.shape);
      const middle = (a: readonly number[], b: readonly number[]) => (a[0] + b[0]) / 2;
      /** Whether part of the bike is so near that a strip has only one side to go by. */
      const covered = (i: number) => {
        for (let dy = -10; dy <= 10; dy += 2)
          for (let dx = -10; dx <= 10; dx += 2) if (layer.front[i + dy * layer.w + dx] > 0) return true;
        return false;
      };
      const edge = { near: 0, wrong: 0 };
      const seam = { near: 0, wrong: 0 };
      for (let i = 0; i < layer.w * layer.h; i++) {
        const dx = layer.x0 + (i % layer.w) + 0.5 - wheel.cx;
        const dy = layer.y0 + Math.floor(i / layer.w) + 0.5 - wheel.cy;
        const x = (round.a * dx + round.b * dy) / m.pxPerMm;
        const y = (round.c * dx + round.d * dy) / m.pxPerMm; // downward
        const out = Math.hypot(x, y);
        if (out < 95 || out > 246 || covered(i)) continue;
        const beside = x - (DOOR.side - DOOR.lean * y);
        const below = y - DOOR.foot;
        const far = below < 0 ? Math.abs(beside) : beside < 0 ? below : Math.hypot(beside, below);
        if (far > 1.6 && far < 9) {
          edge.near++;
          const door = beside < 0 && below < 0;
          if (layer.bare[i * 4] > middle(COLOUR.door, COLOUR.wall) !== door) edge.wrong++;
        }
        if (beside > -24) continue; // past the seams' ends
        if (DOOR.seams.some((up) => Math.abs(-y - (up - DOOR.fall * x)) < 0.5)) {
          seam.near++;
          if (layer.bare[i * 4] > middle(COLOUR.door, COLOUR.seam)) seam.wrong++;
        }
      }
      expect(edge.near).toBeGreaterThan(2000);
      expect(edge.wrong / edge.near).toBeLessThan(0.001);
      expect(seam.near).toBeGreaterThan(200);
      expect(seam.wrong / seam.near).toBeLessThan(0.04);
    });
});
