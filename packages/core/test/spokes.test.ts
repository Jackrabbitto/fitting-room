import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { oldSpokes, type Opening, type Strip } from '../src/spokes.ts';

/*
 * A wheel's opening drawn on its own, seen square-on, with every spoke and the valve known.
 */

const INNER = 262;
const DISC = 82;
const HALF = 300;
const RAD = Math.PI / 180;

type Point = readonly [number, number];
type Leg = { hub: Point; rim: Point };
/** Midway between spokes or not, and moved with them where the wheel is seen from an angle. */
type Valve = { deg: number; moved?: Point };

const plus = ([ax, ay]: Point, [bx, by]: Point): Point => [ax + bx, ay + by];

/** A place on the rim, in degrees. */
const onRim = (deg: number): Point => [INNER * Math.cos(deg * RAD), INNER * Math.sin(deg * RAD)];

/** Spokes drilled evenly, each leaving the hub to one side or the other of straight out. */
const evenly = (holes: number): Leg[] =>
  Array.from({ length: holes }, (_, i) => {
    const deg = 4 + (i * 360) / holes;
    const from = deg + (i % 4 < 2 ? 70 : -70);
    return { hub: [22 * Math.cos(from * RAD), 22 * Math.sin(from * RAD)], rim: onRim(deg) };
  });

/** Spokes laced in threes, as far apart as on Campagnolo’s pictures of its Bora wheels. */
const inThrees = (): Leg[] =>
  Array.from({ length: 21 }, (_, i) => {
    const deg = 8 + (Math.floor(i / 3) * 360) / 7 + ((i % 3) - 1) * 7.1;
    return { hub: [0, 0], rim: onRim(deg) };
  });

function opening(legs: Leg[], valve: Valve | null): Opening {
  const canvas = createCanvas(2 * HALF, 2 * HALF);
  const g = canvas.getContext('2d');
  g.fillStyle = 'rgb(128, 134, 126)';
  g.fillRect(0, 0, 2 * HALF, 2 * HALF);
  // a wall with streaks and spots of its own
  for (let i = 0; i < 260; i++) {
    const some = (n: number) => {
      const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    const v = Math.round(100 + 60 * some(1));
    g.fillStyle = `rgb(${v}, ${v + 4}, ${v - 4})`;
    g.fillRect(some(2) * 2 * HALF, some(3) * 2 * HALF, 6 + 60 * some(4), 6 + 30 * some(5));
  }
  g.translate(HALF, HALF);
  const line = ([ax, ay]: Point, [bx, by]: Point, width: number, colour: string) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  };
  for (const { hub, rim } of legs) line(hub, rim, 2, 'rgb(52, 54, 58)');
  if (valve) {
    const { rim, way } = stem(valve);
    line(rim, [rim[0] - 38 * way[0], rim[1] - 38 * way[1]], 6, 'rgb(20, 22, 24)');
  }
  const { data } = g.getImageData(0, 0, 2 * HALF, 2 * HALF);
  const colour = (x: number, y: number): [number, number, number] => {
    const u = Math.min(2 * HALF - 2, Math.max(0, x + HALF - 0.5));
    const v = Math.min(2 * HALF - 2, Math.max(0, y + HALF - 0.5));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const at = (c: number, di: number, dj: number) => data[((j + dj) * 2 * HALF + i + di) * 4 + c];
    const [a, b] = [u - i, v - j];
    const one = (c: number) =>
      (at(c, 0, 0) * (1 - a) + at(c, 1, 0) * a) * (1 - b) + (at(c, 0, 1) * (1 - a) + at(c, 1, 1) * a) * b;
    return [one(0), one(1), one(2)];
  };
  return {
    colour,
    grey: (x, y) => {
      const [r, g, b] = colour(x, y);
      return 0.3 * r + 0.59 * g + 0.11 * b;
    },
    hidden: () => false,
    widen: () => 1,
    inner: INNER,
    keep: 30,
    k: 1,
    q: 1,
  };
}

/** Where a valve meets the rim, and which way is out along it. */
const stem = ({ deg, moved = [0, 0] }: Valve) => ({
  rim: plus(onRim(deg), moved),
  way: [Math.cos(deg * RAD), Math.sin(deg * RAD)] as const,
});

const covers = (strips: Strip[], x: number, y: number) =>
  strips.some(({ psi, d, half, from, to }) => {
    const along = Math.cos(psi) * x + Math.sin(psi) * y;
    const across = Math.cos(psi) * y - Math.sin(psi) * x;
    return along >= from && along <= to && Math.abs(across - d) < half;
  });

/** How much of the spokes the strips cover, between the brake disc and the rim's edge. */
function taken(strips: Strip[], legs: Leg[]) {
  let on = 0;
  let of = 0;
  for (const { hub, rim } of legs)
    for (let t = 0; t <= 1; t += 0.01) {
      const x = hub[0] + (rim[0] - hub[0]) * t;
      const y = hub[1] + (rim[1] - hub[1]) * t;
      const out = Math.hypot(x, y);
      if (out < DISC || out > INNER) continue;
      of++;
      if (covers(strips, x, y)) on++;
    }
  return on / of;
}

function valveTaken(strips: Strip[], valve: Valve) {
  const { rim, way } = stem(valve);
  let on = 0;
  let of = 0;
  for (let mm = 1; mm <= 38; mm++) {
    const [x, y] = [rim[0] - mm * way[0], rim[1] - mm * way[1]];
    if (Math.hypot(x, y) > INNER) continue;
    of++;
    if (covers(strips, x, y)) on++;
  }
  return on / of;
}

describe('the spokes of the wheel in a photo', () => {
  for (const holes of [16, 18, 20, 21, 24, 28])
    it(`are counted and found, all ${holes}`, () => {
      const legs = evenly(holes);
      const found = oldSpokes(opening(legs, null));
      expect(found.holes).toBe(holes);
      expect(taken(found.spokes, legs)).toBeGreaterThan(0.97);
    });

  it('are found round a hub that is seen to one side of the rim’s middle', () => {
    // As from an angle: the holes and the hub are behind the edge that is read, by half the rim's
    // width, and all of them are seen moved the same way.
    const moved = [-26, 12] as const;
    const legs = evenly(24).map(({ hub, rim }) => ({ hub: plus(hub, moved), rim: plus(rim, moved) }));
    const valve = { deg: 71.5, moved };
    const found = oldSpokes({ ...opening(legs, valve), q: 0.9 });
    expect(found.holes).toBe(24);
    expect(taken(found.spokes, legs)).toBeGreaterThan(0.95);
    expect(valveTaken(found.valves, valve)).toBeGreaterThan(0.95);
  });

  it('are not counted where they are laced in threes, and mostly found all the same', () => {
    const legs = inThrees();
    const found = oldSpokes(opening(legs, null));
    expect(found.holes).toBeNull();
    expect(taken(found.spokes, legs)).toBeGreaterThan(0.85);
  });
});

describe('the valve of the wheel in a photo', () => {
  // midway between two spokes on most wheels, and 38 % of the way on two of Zipp's
  for (const part of [0.5, 0.38, 0.62])
    it(`is found ${100 * part} % of the way between two spokes`, () => {
      const legs = evenly(20);
      const valve = { deg: 4 + (5 + part) * 18 };
      const found = oldSpokes(opening(legs, valve));
      expect(found.holes).toBe(20);
      expect(valveTaken(found.valves, valve)).toBe(1);
      expect(taken(found.spokes, legs)).toBeGreaterThan(0.97);
    });

  it('is found where the holes could not be counted', () => {
    const valve = { deg: 110 };
    const legs = inThrees();
    const found = oldSpokes(opening(legs, valve));
    expect(found.holes).toBeNull();
    expect(valveTaken(found.valves, valve)).toBe(1);
  });
});
