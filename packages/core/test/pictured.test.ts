import { beforeAll, describe, expect, it } from 'vitest';
import {
  flatGround,
  prepareSwap,
  prepareTyre,
  renderTyre,
  RIM_EDGE_RADIUS_MM,
  studyBike,
  toGray,
  toRound,
  tyreStandsMm,
  wholeWheel,
  type BikeStudy,
  type RimWheel,
  type SwapLayer,
} from '../src/index.ts';
import {
  CALIPER,
  COLOUR,
  colourSegmenter,
  KNOB,
  RIM_DEPTH,
  scene,
  SCENE,
  TYRE_MM,
  type Extras,
  type Scene,
} from './support/scene.ts';

/*
 * A bike as its maker pictures it: side on, on a ground of one flat colour. What lies behind its wheels is
 * known there, so an old wheel and an old tyre leave nothing of themselves behind. And one of its wheels by
 * itself, for a list.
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
    for (const taken of [{ shaded: true }, { gravel: true }, { hedge: true }, { lawn: true }])
      expect(flatGround(scene(false, undefined, SCENE, taken).px, W, H), JSON.stringify(taken)).toBeNull();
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
    const near = [-2, -1, 0, 1, 2];
    const byFork = (i: number) => near.some((dy) => near.some((dx) => front[i + dy * w + dx] > 0));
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

/** A bike on such a ground with another tyre on each wheel, this wide, and what is beside them. */
class Shod {
  readonly drawn: Scene;
  readonly widthMm: number;
  seen!: BikeStudy;
  after!: Record<'rear' | 'front', Uint8ClampedArray>;

  constructor(extras: Extras, widthMm: number) {
    this.drawn = scene(false, undefined, SCENE, extras);
    this.widthMm = widthMm;
  }

  async ready() {
    this.seen = await study(this.drawn);
    this.after = { rear: this.shod('rear'), front: this.shod('front') };
  }

  /** The picture with the new tyre on one of its wheels. */
  private shod(which: 'rear' | 'front') {
    const { px } = this.drawn;
    const side = which === 'rear' ? 'left' : 'right';
    const { shape, tyre } = this.seen.bike[side];
    const { edge, pxPerMm: k } = this.seen.measure[side];
    const wheel = { shape, edge, tyre: tyre! };
    const front = this.seen.front[which];
    const layer = prepareTyre(px, W, H, wheel, k, front, [255, 255, 255], flatGround(px, W, H));
    const over = new Uint8ClampedArray(layer.w * layer.h * 4);
    renderTyre(layer, { tall: tyreStandsMm(this.widthMm) * k, tread: 'slick', wall: 'own' }, over);
    const out = new Uint8ClampedArray(px);
    for (let i = 0; i < layer.w * layer.h; i++) {
      const o = ((layer.y0 + Math.floor(i / layer.w)) * W + layer.x0 + (i % layer.w)) * 4;
      const a = over[i * 4 + 3] / 255;
      for (let c = 0; c < 3; c++) out[o + c] = out[o + c] * (1 - a) + over[i * 4 + c] * a;
    }
    return out;
  }

  /** Every pixel between two distances from a hub, in millimetres. */
  *round(which: 'rear' | 'front', from: number, to: number) {
    const { inner, shape } = this.drawn.bike[which === 'rear' ? 'left' : 'right'];
    const m = toRound(shape);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - inner.cx;
        const dy = y + 0.5 - inner.cy;
        const out = Math.hypot(m.a * dx + m.b * dy, m.c * dx + m.d * dy) / SCENE.pxPerMm;
        if (out > from && out < to) yield { p: y * W + x, out };
      }
  }

  /** Whether a pixel is on a part of the bike, or within a few pixels of one. */
  byPart(p: number, by: number) {
    for (let dy = -by; dy <= by; dy++)
      for (let dx = -by; dx <= by; dx++) if (this.drawn.front[p + dy * W + dx]) return true;
    return false;
  }

  /** The parts whose own colours are at a pixel or within a few of it. */
  partsBy(p: number, by: number) {
    const names = new Set<keyof typeof COLOUR>();
    for (let dy = -by; dy <= by; dy++)
      for (let dx = -by; dx <= by; dx++) {
        const q = p + dy * W + dx;
        if (!this.drawn.front[q]) continue;
        for (const name of Object.keys(COLOUR) as (keyof typeof COLOUR)[])
          if (name !== 'wall' && this.off(this.drawn.px, q, name) < 3) names.add(name);
      }
    return [...names];
  }

  /** How far a pixel is from one of the drawn colours, in the picture as it was or as it is now. */
  off(px: Uint8ClampedArray, p: number, name: keyof typeof COLOUR) {
    return Math.max(...COLOUR[name].map((v, c) => Math.abs(px[p * 4 + c] - v)));
  }
}

describe('a gravel tyre on such a ground, with a road tyre in its place', () => {
  const ROAD_MM = 21;
  const lower = RIM_EDGE_RADIUS_MM + tyreStandsMm(ROAD_MM);
  /** With knobs on its tyres, a front derailleur, and coloured marks on a tyre and its rim. */
  const bike = new Shod({ frame: true, changer: true, knobs: true, petal: true, fallen: true }, ROAD_MM);
  const { px: was, front } = bike.drawn;
  beforeAll(() => bike.ready());
  const isPetal = (p: number) => bike.off(was, p, 'petal') < 60;

  for (const which of ['rear', 'front'] as const) {
    it(`leaves nothing of the old ${which} one, its knobs and what is on it among that`, () => {
      const px = bike.after[which];
      let bare = 0;
      let left = 0;
      for (const { p, out } of bike.round(which, lower + 2, TYRE_MM + KNOB.out + 6)) {
        if (bike.byPart(p, 3) && !isPetal(p)) continue;
        if (isPetal(p) && out > TYRE_MM - 2) continue; // it hangs out past the tyre, which no tyre's own mark does
        bare++;
        if (bike.off(px, p, 'wall') > 2) left++;
      }
      expect(bare).toBeGreaterThan(20_000);
      expect(left).toBe(0);
    });

    it(`and moves nothing beside the ${which} one`, () => {
      const px = bike.after[which];
      let there = 0;
      let kept = 0;
      for (const { p } of bike.round(which, TYRE_MM + KNOB.out + 1, TYRE_MM + 60)) {
        if (!front[p] || isPetal(p)) continue;
        there++;
        if ([0, 1, 2].every((c) => Math.abs(px[p * 4 + c] - was[p * 4 + c]) <= 2)) kept++;
      }
      expect(there).toBeGreaterThan(3000);
      expect(kept / there).toBeGreaterThan(0.995);
    });
  }

  it('takes nothing but the bike for being in front of its wheels', () => {
    for (const { parts } of [bike.seen.front.rear, bike.seen.front.front])
      expect(parts.map(({ name }) => name).filter((name) => name.endsWith('more'))).toEqual([]);
  });
});

describe('a road tyre on such a ground, with a gravel tyre in its place', () => {
  const GRAVEL_MM = 50;
  const wider = RIM_EDGE_RADIUS_MM + tyreStandsMm(GRAVEL_MM);
  const bike = new Shod({ frame: true, changer: true }, GRAVEL_MM);
  const { px: was, front } = bike.drawn;
  beforeAll(() => bike.ready());

  for (const [which, parts] of [
    ['rear', ['tube', 'changer']],
    ['front', ['tube', 'fork']],
  ] as const) {
    it(`goes behind the frame at the ${which}`, () => {
      const px = bike.after[which];
      let there = 0;
      let kept = 0;
      for (const { p } of bike.round(which, TYRE_MM + 4, wider + 10)) {
        if (!front[p] || !parts.some((name) => bike.off(was, p, name) < 3)) continue;
        there++;
        if ([0, 1, 2].every((c) => Math.abs(px[p * 4 + c] - was[p * 4 + c]) <= 2)) kept++;
      }
      expect(there).toBeGreaterThan(400);
      expect(kept / there).toBeGreaterThan(0.995);
    });

    it(`with none of the ground’s light left between the two at the ${which}`, () => {
      const px = bike.after[which];
      let there = 0;
      let light = 0;
      for (const { p } of bike.round(which, TYRE_MM + 4, wider - 3)) {
        // an edge is some of the part and some of the tyre behind it, and nothing else
        const beside = bike.partsBy(p, 3);
        if (!beside.length) continue;
        there++;
        const most = (c: number) => Math.max(COLOUR.tyre[c], ...beside.map((name) => COLOUR[name][c])) + 10;
        if ([0, 1, 2].some((c) => px[p * 4 + c] > most(c))) light++;
      }
      expect(there).toBeGreaterThan(600);
      expect(light / there).toBeLessThan(0.005);
    });
  }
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
