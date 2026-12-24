import { beforeAll, describe, expect, it } from 'vitest';
import {
  prepareSwap,
  prepareTyre,
  readyPicture,
  renderSwap,
  renderTyre,
  RIM_EDGE_RADIUS_MM,
  studyBike,
  toGray,
  toRound,
  tyreStandsMm,
  type BikeStudy,
  type TyreLayer,
  type TyreLook,
} from '../src/index.ts';
import {
  COLOUR,
  colourSegmenter,
  GRAIN,
  LAWN,
  PETAL,
  PRINT,
  scene,
  SCENE,
  TYRE_MM,
  type Extras,
  type Scene,
} from './support/scene.ts';

const { pxPerMm, wheelbase } = SCENE;
/** The drawn tyre's own width, from how far it stands past the rim. */
const OWN_MM = (TYRE_MM - RIM_EDGE_RADIUS_MM + 6) / 1.04;

/** A drawn bike, studied, with both tyres ready to be drawn again. */
class Drawn {
  readonly W: number;
  readonly H: number;
  readonly s: Scene;
  readonly model: ReturnType<typeof colourSegmenter>;
  study!: BikeStudy;
  layers!: Record<'rear' | 'front', TyreLayer>;

  constructor(extras: Extras, model: Parameters<typeof colourSegmenter>[0] = {}, size = SCENE) {
    this.W = size.W;
    this.H = size.H;
    // as somebody would photograph it: what a tyre is on in a maker's own picture, pictured.test.ts has
    this.s = scene(false, undefined, size, { shaded: true, ...extras });
    this.model = colourSegmenter(model);
  }

  async ready() {
    const { W, H } = this;
    const { px, bike } = this.s;
    const grey = { g: toGray(px, W, H), W, H, k: 1 };
    this.study = await studyBike(px, W, H, grey, bike, this.model, { wheelbaseMm: wheelbase });
    this.layers = { rear: this.layer('rear', px), front: this.layer('front', px) };
  }

  /** A wheel made ready to be taken out, from this photo or a copy with other colours. */
  swap(which: 'rear' | 'front', px: Uint8ClampedArray) {
    const side = which === 'rear' ? 'left' : 'right';
    const w = this.study.bike[side];
    const m = this.study.measure[side];
    const wheel = { shape: w.shape, cx: w.inner.cx, cy: w.inner.cy, inner: w.inner.r, edge: m.edge };
    const swap = prepareSwap(px, this.W, this.H, wheel, m.pxPerMm, this.study.front[which]);
    return { swap, wheel, tyre: w.tyre, pxPerMm: m.pxPerMm };
  }

  /** A tyre made ready to be drawn again, from this photo or a copy with other colours. */
  layer(which: 'rear' | 'front', px: Uint8ClampedArray): TyreLayer {
    const { swap, wheel, tyre, pxPerMm } = this.swap(which, px);
    if (!tyre) throw new Error('no tyre');
    const { shape, edge } = wheel;
    const front = this.study.front[which];
    return prepareTyre(px, this.W, this.H, { shape, edge, tyre }, pxPerMm, front, swap.white);
  }

  /** A photo with a new wheel in it: a plain grey disc, so whatever else shows is the old one's. */
  wheeled(which: 'rear' | 'front', px: Uint8ClampedArray): Uint8ClampedArray {
    const { swap, wheel } = this.swap(which, px);
    const w = 400;
    const disc = { w, h: w, px: new Uint8ClampedArray(w * w * 4), cx: 200, cy: 200, rimOut: 196, rimIn: 160 };
    for (let i = 0; i < w * w; i++)
      if (Math.hypot((i % w) - 199.5, Math.floor(i / w) - 199.5) <= 199)
        disc.px.set([60, 60, 60, 255], i * 4);
    const out = new Uint8ClampedArray(swap.w * swap.h * 4);
    renderSwap(swap, readyPicture(disc), wheel.edge.r * (160 / 196), out);
    const all = new Uint8ClampedArray(px);
    for (let y = 0; y < swap.h; y++)
      all.set(out.subarray(y * swap.w * 4, (y + 1) * swap.w * 4), ((swap.y0 + y) * this.W + swap.x0) * 4);
    return all;
  }

  /**
   * The photo with a tyre this wide on one wheel, and which of its pixels were drawn over.
   *
   * @param photo another photo of the same bike to draw it on, with that one's own layer
   */
  draw(
    which: 'rear' | 'front',
    widthMm: number,
    how: Partial<TyreLook> = {},
    photo = { px: this.s.px, layer: this.layers[which] },
  ) {
    const { W, H } = this;
    const { layer } = photo;
    const tall = layer.tall + (tyreStandsMm(widthMm) - tyreStandsMm(OWN_MM)) * layer.pxPerMm;
    const over = new Uint8ClampedArray(layer.w * layer.h * 4);
    const changed = renderTyre(layer, { tall, tread: 'own', wall: 'own', ...how }, over);
    const px = new Uint8ClampedArray(photo.px);
    const touched = new Uint8Array(W * H);
    for (let y = 0; y < layer.h; y++) {
      for (let x = 0; x < layer.w; x++) {
        const o = (y * layer.w + x) * 4;
        const p = (layer.y0 + y) * W + layer.x0 + x;
        const a = over[o + 3] / 255;
        if (a > 0.02) touched[p] = 1;
        for (let c = 0; c < 3; c++) px[p * 4 + c] = px[p * 4 + c] * (1 - a) + over[o + c] * a;
      }
    }
    return { px, touched, changed };
  }

  /** Every pixel near a wheel, with its distance from the hub in millimetres and its direction in degrees. */
  *near(which: 'rear' | 'front', from: number, to: number) {
    const { W, H } = this;
    const { inner, shape } = this.s.bike[which === 'rear' ? 'left' : 'right'];
    const m = toRound(shape);
    // straight up on the bike is straight up the photo, or near enough, on a wheel this little turned
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - inner.cx;
        const dy = y + 0.5 - inner.cy;
        const u = m.a * dx + m.b * dy;
        const v = m.c * dx + m.d * dy;
        const mm = Math.hypot(u, v) / pxPerMm;
        if (mm < from || mm > to) continue;
        yield { p: y * W + x, mm, deg: ((Math.atan2(-v, u) * 180) / Math.PI + 360) % 360 };
      }
    }
  }

  /** Whether a pixel is in the body of a part. Its edge is half wall already, and may be drawn either way. */
  solid(p: number) {
    return [p, p - 1, p + 1, p - this.W, p + this.W].every((q) => this.s.front[q]);
  }

  /** Whether a pixel is on a part or right beside one, where it is half the part's. */
  touches(p: number) {
    return [p, p - 1, p + 1, p - this.W, p + this.W].some((q) => this.s.front[q]);
  }

  /** The mean colour of a band round a wheel, over directions nothing stands in front of. */
  band(px: Uint8ClampedArray, which: 'rear' | 'front', from: number, to: number, a = 0, b = 360) {
    const sum = [0, 0, 0];
    let n = 0;
    for (const { p, deg } of this.near(which, from, to)) {
      if (this.s.front[p] || deg < a || deg > b) continue;
      for (let c = 0; c < 3; c++) sum[c] += px[p * 4 + c];
      n++;
    }
    return sum.map((v) => v / n);
  }
}

/** Directions clear of the frame, the stays and the fork, on both wheels. */
const CLEAR = { rear: [100, 240], front: [-0, 70] } as const;
const like = (a: readonly number[], b: readonly number[]) => Math.max(...a.map((v, c) => Math.abs(v - b[c])));
const at = (px: Uint8ClampedArray, p: number) => [px[p * 4], px[p * 4 + 1], px[p * 4 + 2]];

describe('another tyre', () => {
  const bike = new Drawn({ frame: true, changer: true });
  beforeAll(() => bike.ready());

  for (const which of ['rear', 'front'] as const) {
    const [a, b] = CLEAR[which];

    it(`leaves the photo alone where the ${which} tyre is the one asked for`, () => {
      expect(bike.draw(which, OWN_MM).changed).toBe(false);
    });

    it(`stands a wider ${which} tyre at its own height`, () => {
      const wide = 45;
      const edge = RIM_EDGE_RADIUS_MM + tyreStandsMm(wide);
      expect(edge).toBeGreaterThan(TYRE_MM + 10);
      const { px } = bike.draw(which, wide);
      expect(like(bike.band(px, which, TYRE_MM + 1, edge - 2, a, b), COLOUR.tyre)).toBeLessThan(8);
      expect(like(bike.band(px, which, edge + 2, edge + 8, a, b), COLOUR.wall)).toBeLessThan(6);
    });

    it(`draws in what a lower ${which} tyre leaves bare`, () => {
      const edge = RIM_EDGE_RADIUS_MM + tyreStandsMm(23);
      expect(edge).toBeLessThan(TYRE_MM - 7);
      const { px } = bike.draw(which, 23);
      expect(like(bike.band(px, which, RIM_EDGE_RADIUS_MM + 3, edge - 2, a, b), COLOUR.tyre)).toBeLessThan(8);
      expect(like(bike.band(px, which, edge + 2, TYRE_MM + 6, a, b), COLOUR.wall)).toBeLessThan(6);
    });

    it(`passes a wider ${which} tyre behind the frame`, () => {
      const { px, touched } = bike.draw(which, 50);
      let there = 0;
      let kept = 0;
      for (const { p } of bike.near(which, RIM_EDGE_RADIUS_MM + 3, RIM_EDGE_RADIUS_MM + tyreStandsMm(50))) {
        if (!bike.solid(p)) continue;
        there++;
        if (!touched[p] || like(at(px, p), at(bike.s.px, p)) < 12) kept++;
      }
      expect(there).toBeGreaterThan(1500);
      expect(kept / there).toBeGreaterThan(0.96);
    });
  }

  it('finds the front derailleur over the tyre', () => {
    expect(bike.study.front.rear.parts.map((p) => p.name)).toContain('front derailleur');
  });

  it('gives a tyre tan walls, and leaves its tread black', () => {
    const stands = tyreStandsMm(OWN_MM);
    const { px } = bike.draw('front', OWN_MM, { wall: 'tan' });
    const across = (from: number, to: number) =>
      bike.band(
        px,
        'front',
        RIM_EDGE_RADIUS_MM + from * stands,
        RIM_EDGE_RADIUS_MM + to * stands,
        ...CLEAR.front,
      );
    const [r, g, b] = across(0.2, 0.5);
    expect(r).toBeGreaterThan(g + 10);
    expect(g).toBeGreaterThan(b + 10);
    expect(like(across(0.8, 0.95), COLOUR.tyre)).toBeLessThan(8);
  });

  it('gives a gravel tyre knobs of a knob’s real size, whatever the photo’s', () => {
    const wide = 45;
    const { px } = bike.draw('front', wide, { tread: 'knobs' });
    // brightness along the outer part of the tyre, over a stretch clear of everything
    const edge = RIM_EDGE_RADIUS_MM + tyreStandsMm(wide);
    const by = new Map<number, number[]>();
    for (const { p, deg } of bike.near('front', edge - 7, edge - 4)) {
      if (deg > 65) continue;
      const key = Math.floor(deg * 4);
      by.set(key, [...(by.get(key) ?? []), px[p * 4]]);
    }
    const along = [...by.entries()]
      .sort((p, q) => p[0] - q[0])
      .map(([, v]) => v.reduce((t, n) => t + n, 0) / v.length);
    const middle = along.reduce((t, v) => t + v, 0) / along.length;
    let turns = 0;
    for (let i = 1; i < along.length; i++) if (along[i - 1] < middle && along[i] >= middle) turns++;
    const pitch = (65 * (Math.PI / 180) * edge) / turns;
    expect(pitch).toBeGreaterThan(8);
    expect(pitch).toBeLessThan(11);
  });
});

describe('the side walls of the tyre in the photo', () => {
  const bike = new Drawn({ frame: true });
  beforeAll(() => bike.ready());

  type Paint = (deg: number) => readonly number[];
  /** The front tyre with its walls and its tread in these colours, the walls from this far out. */
  const painted = (wall: Paint, tread: Paint = () => COLOUR.tyre, from = RIM_EDGE_RADIUS_MM) => {
    const px = new Uint8ClampedArray(bike.s.px);
    const shoulder = RIM_EDGE_RADIUS_MM + 0.68 * (TYRE_MM - RIM_EDGE_RADIUS_MM);
    for (const { p, mm, deg } of bike.near('front', from, TYRE_MM))
      if (!bike.s.front[p]) px.set((mm < shoulder ? wall : tread)(deg), p * 4);
    return { px, layer: bike.layer('front', px) };
  };
  /** Whether it is taken for a tan-walled one. */
  const tan = (wall: Paint, tread?: Paint) => painted(wall, tread).layer.tanWalls;

  it('are black however grey the sun turns them', () => {
    expect(tan(() => COLOUR.tyre)).toBe(false);
    expect(tan(() => [128, 128, 130])).toBe(false);
    // low sun: warm on the walls all the way round, and the far half of the tread lit by blue sky alone
    const tread: Paint = (deg) => (deg < 180 ? [92, 86, 78] : [30, 35, 46]);
    expect(tan(() => [150, 142, 130], tread)).toBe(false);
  });

  it('are tan by their colour, no paler than the tread or not', () => {
    for (const wall of [
      [199, 173, 133], // cream
      [176, 138, 97], // tan
      [112, 74, 45], // brown
      [40, 27, 17], // brown, in shade
    ])
      expect(
        tan(() => wall),
        wall.join(' '),
      ).toBe(true);
  });

  /** How many pixels in a band round the wheel are warm in colour, clear of the fork and of its edge. */
  const warm = (px: Uint8ClampedArray, from: number, to: number) => {
    let n = 0;
    for (const { p } of bike.near('front', from, to))
      if (!bike.touches(p) && px[p * 4] - px[p * 4 + 2] > 14) n++;
    return n;
  };

  it('leave no line of tan at the rim’s edge under black ones, though a photo blurs them over it', () => {
    const photo = painted(() => [176, 138, 97], undefined, RIM_EDGE_RADIUS_MM - 1.8);
    const { px } = bike.draw('front', OWN_MM, { wall: 'black', ownRim: true }, photo);
    expect(warm(photo.px, RIM_EDGE_RADIUS_MM - 4, TYRE_MM + 1)).toBeGreaterThan(20000);
    expect(warm(px, RIM_EDGE_RADIUS_MM - 4, TYRE_MM + 1)).toBe(0);
  });

  it('leave none between them and a new wheel, and take nothing off its rim', () => {
    const photo = painted(() => [176, 138, 97], undefined, RIM_EDGE_RADIUS_MM - 1.8);
    const px = bike.wheeled('front', photo.px);
    const fitted = bike.draw('front', OWN_MM, { wall: 'black' }, { px, layer: photo.layer });
    expect(warm(fitted.px, RIM_EDGE_RADIUS_MM - 8, TYRE_MM + 1)).toBe(0);
    for (const { p } of bike.near('front', RIM_EDGE_RADIUS_MM - 8, RIM_EDGE_RADIUS_MM - 1.4))
      expect(fitted.touched[p]).toBe(0);
  });
});

describe('a tyre whose two rings were misread', () => {
  const bike = new Drawn({ frame: true });
  beforeAll(() => bike.ready());

  // From an angle, the line read for the rim's edge can come out crossing the tyre's own edge.
  for (const share of [1, 1.2, 1.7]) {
    it(`leaves no mark out past the wheel, with one ring ${share} of the tyre's height off the other`, () => {
      const { W, H, study, s } = bike;
      const w = study.bike.right;
      const m = study.measure.right;
      if (!w.tyre) throw new Error('no tyre');
      const tall = w.tyre.r - m.edge.r;
      const off = share * tall;
      const edge = { ...m.edge, cx: w.tyre.cx - off, cy: w.tyre.cy };
      const wheel = { shape: { q: 1, phi: 0 }, edge, tyre: w.tyre };
      const layer = prepareTyre(s.px, W, H, wheel, m.pxPerMm, study.front.front, [240, 240, 240]);
      const over = new Uint8ClampedArray(layer.w * layer.h * 4);
      const wider = 1.5;
      renderTyre(layer, { tall: wider * layer.tall, tread: 'slick', wall: 'own' }, over);
      const reach = edge.r + wider * (tall + off) + 2;
      let drawn = 0;
      let stray = 0;
      for (let y = 0; y < layer.h; y++) {
        for (let x = 0; x < layer.w; x++) {
          if (over[(y * layer.w + x) * 4 + 3] < 6) continue;
          drawn++;
          if (Math.hypot(layer.x0 + x + 0.5 - edge.cx, layer.y0 + y + 0.5 - edge.cy) > reach) stray++;
        }
      }
      expect(drawn).toBeGreaterThan(5000);
      expect(stray).toBe(0);
    });
  }
});

describe('a narrow strip of wall between a tyre and a tube', () => {
  const bike = new Drawn({ frame: true }, { runsIn: true });
  beforeAll(() => bike.ready());

  it('is covered by a wider tyre, which is seen to meet the tube', () => {
    for (const which of ['rear', 'front'] as const) {
      const { px } = bike.draw(which, 45, { tread: 'slick' });
      let wall = 0;
      let left = 0;
      let tube = 0;
      let kept = 0;
      const [from, to] = which === 'rear' ? [0, 45] : [115, 160];
      for (const { p, deg } of bike.near(which, TYRE_MM + 2, TYRE_MM + 11)) {
        if (deg < from || deg > to) continue;
        const was = at(bike.s.px, p);
        if (like(was, COLOUR.wall) < 8) {
          wall++;
          if (like(at(px, p), COLOUR.wall) < 60) left++;
        } else if (like(was, COLOUR.tube) < 8) {
          tube++;
          if (like(at(px, p), COLOUR.tube) < 40) kept++;
        }
      }
      expect(wall).toBeGreaterThan(200);
      expect(left / wall).toBeLessThan(0.04);
      expect(kept / tube).toBeGreaterThan(0.93);
    }
  });
});

describe('what is on a tyre and what is in front of it', () => {
  const bike = new Drawn({ frame: true, print: true, petal: true });
  beforeAll(() => bike.ready());

  it('takes lettering for the tyre’s own, and covers it with another tyre', () => {
    const { px } = bike.draw('front', 40, { tread: 'slick' });
    let printed = 0;
    let left = 0;
    for (const { p } of bike.near('front', PRINT.low + 1, PRINT.high - 1)) {
      if (like(at(bike.s.px, p), COLOUR.print) > 30) continue;
      printed++;
      if (px[p * 4] > 90) left++;
    }
    expect(printed).toBeGreaterThan(600);
    expect(left / printed).toBeLessThan(0.03);
  });

  it('keeps a petal in front of a wider tyre, on the old tyre and past it', () => {
    const { px } = bike.draw('rear', 45, { tread: 'slick' });
    const out = Math.hypot(PETAL.x, PETAL.y);
    let there = 0;
    let kept = 0;
    for (const { p } of bike.near('rear', out - 30, out + 30)) {
      if (like(at(bike.s.px, p), COLOUR.petal) > 20) continue;
      there++;
      if (like(at(px, p), COLOUR.petal) < 40) kept++;
    }
    expect(there).toBeGreaterThan(600);
    expect(kept / there).toBeGreaterThan(0.92);
  });
});

describe('a bike standing in grass', () => {
  const bike = new Drawn({ lawn: true });
  beforeAll(() => bike.ready());

  it('stands a wider tyre in the same grass, not on top of it', () => {
    for (const which of ['rear', 'front'] as const) {
      const { px } = bike.draw(which, 45, { tread: 'slick' });
      let lawn = 0;
      let covered = 0;
      for (const { p, mm, deg } of bike.near(which, TYRE_MM + 1, TYRE_MM + 12)) {
        const down = -mm * Math.sin((deg * Math.PI) / 180);
        if (down < LAWN.low + 4) continue;
        if (like(at(bike.s.px, p), COLOUR.lawn) > 20) continue;
        lawn++;
        if (like(at(px, p), COLOUR.lawn) > 60) covered++;
      }
      expect(lawn).toBeGreaterThan(300);
      expect(covered / lawn).toBeLessThan(0.12);
    }
  });
});

describe('a bike on gravel, on a tyre much lower than its own', () => {
  /** Lower by about as much as a road tyre is than a gravel one. */
  const LOW = 19;
  const low = RIM_EDGE_RADIUS_MM + tyreStandsMm(LOW);

  describe('with ground all round it', () => {
    const bike = new Drawn({ frame: true, gravel: true });
    beforeAll(() => bike.ready());

    for (const which of ['rear', 'front'] as const) {
      it(`draws in ground as sharp as the rest behind the ${which} tyre`, () => {
        const { px } = bike.draw(which, LOW);
        const [a, b] = CLEAR[which];
        const { inner } = bike.s.bike[which === 'rear' ? 'left' : 'right'];
        // How much the ground changes from one grain to the next, outward and along. The ground itself
        // changes as much either way; pulled out by half as much again, two thirds as much outward. On
        // real gravel it starts to look smeared at about 1.3 times.
        let outward = 0;
        let along = 0;
        for (const { p, deg } of bike.near(which, low + 4, TYRE_MM + 2)) {
          if (deg < a || deg > b) continue;
          const x = p % bike.W;
          const y = (p / bike.W) | 0;
          const [dx, dy] = [x + 0.5 - inner.cx, y + 0.5 - inner.cy];
          const r = Math.hypot(dx, dy);
          const [ox, oy] = [Math.round((GRAIN * dx) / r), Math.round((GRAIN * dy) / r)];
          outward += (px[p * 4] - px[((y + oy) * bike.W + x + ox) * 4]) ** 2;
          along += (px[p * 4] - px[((y + ox) * bike.W + x - oy) * 4]) ** 2;
        }
        expect(outward / along).toBeGreaterThan(1 / 1.3);
      });

      it(`leaves the frame about the ${which} wheel where it is`, () => {
        const { px } = bike.draw(which, LOW);
        let there = 0;
        let moved = 0;
        for (const { p } of bike.near(which, low, TYRE_MM + 130)) {
          if (!bike.solid(p)) continue;
          there++;
          if (like(at(px, p), at(bike.s.px, p)) > 12) moved++;
        }
        expect(there).toBeGreaterThan(5000);
        expect(moved / there).toBeLessThan(0.02);
      });
    }
  });

  it('leaves the ground as it is where the photo ends just under the wheels', async () => {
    const bike = new Drawn({ gravel: true }, {}, { ...SCENE, H: 912 });
    await bike.ready();
    const { W, H } = bike;
    for (const which of ['rear', 'front'] as const) {
      const { px, touched } = bike.draw(which, LOW);
      const { cx } = bike.s.bike[which === 'rear' ? 'left' : 'right'].inner;
      let drawn = 0;
      let moved = 0;
      for (let x = Math.round(cx - 90); x < cx + 90; x++) {
        for (let y = H - 3; y < H; y++) {
          const p = y * W + x;
          drawn += touched[p];
          moved += Math.abs(px[p * 4] - bike.s.px[p * 4]);
        }
      }
      expect(drawn).toBeGreaterThan(0);
      expect(moved / (180 * 3)).toBeLessThan(5);
    }
  });
});
