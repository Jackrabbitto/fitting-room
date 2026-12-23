import { describe, expect, it } from 'vitest';
import { arrange, type BikeIn, type Room } from './arrange.ts';

/* Where everything on the screen goes, on every size of screen and for every kind of photo. */

const round = (cx: number, cy: number, r: number, q = 0.93) => ({ cx, cy, rx: r * q, ry: r });

/** Photos a rider might bring, each with a bike somewhere in it. */
const PHOTOS: Record<string, BikeIn> = {
  'upright, square on': {
    W: 1350,
    H: 1800,
    wheels: [round(440, 1417, 176), round(924, 1430, 178)],
    rim: 160,
    cut: true,
    top: 1060,
  },
  'upright, the front wheel nearer': {
    W: 1350,
    H: 1800,
    wheels: [round(318, 1400, 205), round(874, 1466, 228)],
    rim: 190,
    cut: true,
    top: 1100,
  },
  'lying, the bike filling it': {
    W: 1800,
    H: 1350,
    wheels: [round(400, 940, 320), round(1390, 950, 330)],
    rim: 285,
    cut: true,
    top: 150,
  },
  'lying, the bike far off': {
    W: 1800,
    H: 1200,
    wheels: [round(760, 800, 95), round(1040, 806, 97)],
    rim: 84,
    cut: true,
    top: 590,
  },
  'a tyre that was not made out': {
    W: 1350,
    H: 1800,
    wheels: [round(440, 1417, 176), round(924, 1430, 178)],
    rim: 160,
    cut: false,
    top: 1060,
  },
  'a wheel cut off by its lower edge': {
    W: 1800,
    H: 1350,
    wheels: [round(420, 1010, 300), round(1350, 1100, 330)],
    rim: 270,
    cut: true,
    top: 330,
  },
};

/** Screens, and how much of each the words at the top and the bottom take. */
const SCREENS: Record<string, Room> = {
  'a tall phone': { W: 390, H: 844, head: 168, foot: 178 },
  'a phone': { W: 390, H: 664, head: 106, foot: 166 },
  'a phone, in another app': { W: 390, H: 610, head: 96, foot: 166 },
  'a small phone': { W: 360, H: 640, head: 100, foot: 166 },
  'a phone, the bike being the rider’s own': { W: 390, H: 664, head: 60, foot: 166 },
  'the same, in another app': { W: 390, H: 610, head: 60, foot: 166 },
  'a pane': { W: 700, H: 800, head: 150, foot: 176 },
};

const each = Object.entries(SCREENS).flatMap(([screen, room]) =>
  Object.entries(PHOTOS).map(([photo, bike]) => ({ screen, photo, room, bike })),
);

describe('arrange', () => {
  it.each(each)('$photo, on $screen: nothing lies over anything else', ({ room, bike }) => {
    const at = arrange(room, bike);
    const [left, right] = bike.wheels;
    const sx = (x: number) => at.x + x * at.k;
    const sy = (y: number) => at.y + y * at.k;

    // the bike is on the screen, and under the words at the top
    expect(sx(left.cx - left.rx)).toBeGreaterThanOrEqual(-0.5);
    expect(sx(right.cx + right.rx)).toBeLessThanOrEqual(room.W + 0.5);
    expect(sy(bike.top)).toBeGreaterThanOrEqual(room.head - 12.5);
    // there is photo wherever photo is shown, and as much beside it on one side as on the other
    expect(at.x).toBeLessThanOrEqual(at.left + 0.5);
    expect(sx(bike.W)).toBeGreaterThanOrEqual(at.right - 0.5);
    expect(at.left).toBeCloseTo(room.W - at.right);
    expect(at.y).toBeLessThanOrEqual(at.from + 0.5);
    expect(sy(bike.H)).toBeGreaterThanOrEqual(at.edge - 0.5);
    // the row of wheels stands clear of the bike's own, and of the words under it
    expect(at.low).toBeGreaterThanOrEqual(at.edge);
    expect(at.stand).toBeGreaterThan(at.low + 5);
    // and of the two buttons on the photo's edge
    expect(at.stand).toBeGreaterThan(at.edge + 24);
    expect(at.stand + at.wheel).toBeLessThan(room.H - room.foot);
    expect(at.wheel).toBeGreaterThanOrEqual(70);
  });

  it('makes the bike as wide as a phone, and stands it out of the photo', () => {
    for (const photo of ['upright, square on', 'upright, the front wheel nearer'])
      for (const screen of ['a tall phone', 'a phone', 'a phone, in another app']) {
        const bike = PHOTOS[photo];
        const at = arrange(SCREENS[screen], bike);
        const [left, right] = bike.wheels;
        const across = (right.cx + right.rx - left.cx + left.rx) * at.k;
        expect(across, `${photo}, on ${screen}`).toBeGreaterThan(390 * 0.8);
        expect(at.low - at.edge).toBeGreaterThan(10);
      }
  });

  it('shows the photo from the top of the screen where it is tall enough, and under the bar where not', () => {
    const own = SCREENS['a phone, the bike being the rider’s own'];
    expect(arrange(own, PHOTOS['upright, square on']).from).toBe(0);
    const lying = arrange(own, PHOTOS['lying, the bike filling it']);
    expect(lying.from).toBe(own.head);
    expect(lying.y).toBeCloseTo(own.head);
  });

  it('cuts the photo square where a tyre was not made out, with the ground under the wheels left in', () => {
    const bike = PHOTOS['a tyre that was not made out'];
    const at = arrange(SCREENS['a phone'], bike);
    expect(at.low).toBe(at.edge);
    expect(at.out).toEqual([false, false]);
    expect(at.edge).toBeGreaterThan(at.y + (1430 + 178) * at.k);
  });

  it('stands only a whole wheel out of the photo', () => {
    const at = arrange(SCREENS['a phone'], PHOTOS['a wheel cut off by its lower edge']);
    expect(at.out[1]).toBe(false);
    expect(at.low).toBeLessThanOrEqual(at.y + 1350 * at.k + 0.5);
    const both = arrange(SCREENS['a phone'], PHOTOS['upright, square on']);
    expect(both.out).toEqual([true, true]);
  });

  it('sets the row at the scale of the bike where there is room for it', () => {
    const at = arrange(SCREENS['a tall phone'], PHOTOS['upright, the front wheel nearer']);
    expect(at.wheel).toBeCloseTo(2 * 190 * at.k, 0);
  });

  it('has a rider’s photo reach both sides of a phone, and leaves no sliver of floor beside any', () => {
    for (const { screen, photo, room, bike } of each) {
      const at = arrange(room, bike);
      const name = `${photo}, on ${screen}`;
      if (room.W < 400 && room.head <= 60) expect([at.left, at.right], name).toEqual([0, room.W]);
      expect(at.left === 0 || at.left > 11, `${name}: ${at.left}`).toBe(true);
    }
  });

  it('begins every photo at the top of a wide screen, where nothing is written over it', () => {
    const room = { W: 760, H: 800, head: 24, foot: 48, short: 0 };
    for (const [photo, bike] of Object.entries(PHOTOS)) {
      const at = arrange(room, bike);
      expect(at.from, photo).toBe(0);
      expect(at.y, photo).toBeLessThanOrEqual(0.5);
      expect(at.stand + at.wheel, photo).toBeLessThanOrEqual(800 - 48);
    }
  });
});
