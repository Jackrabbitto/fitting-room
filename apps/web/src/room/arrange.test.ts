import { describe, expect, it } from 'vitest';
import { arrange, rowBeside, type BikeIn, type Room } from './arrange.ts';
import { mostFor } from './row.ts';

/* Where everything on the screen goes, on every size of screen and for every kind of photo. */

const round = (cx: number, cy: number, r: number, q = 0.93) => ({ cx, cy, rx: r * q, ry: r });

/** Photos a rider might bring, each with a bike somewhere in it. */
const PHOTOS: Record<string, BikeIn> = {
  'upright, square on': {
    W: 1350,
    H: 1800,
    wheels: [round(440, 1417, 176), round(924, 1430, 178)],
    rim: 160,
    top: 1060,
  },
  'upright, the front wheel nearer': {
    W: 1350,
    H: 1800,
    wheels: [round(318, 1400, 205), round(874, 1466, 228)],
    rim: 190,
    top: 1100,
  },
  'lying, the bike filling it': {
    W: 1800,
    H: 1350,
    wheels: [round(400, 940, 320), round(1390, 950, 330)],
    rim: 285,
    top: 150,
  },
  'lying, the bike far off': {
    W: 1800,
    H: 1200,
    wheels: [round(760, 800, 95), round(1040, 806, 97)],
    rim: 84,
    top: 590,
  },
  'upright, the bike filling it, from an angle': {
    W: 1350,
    H: 1800,
    wheels: [round(200, 800, 350, 0.5), round(1000, 1500, 470, 0.85)],
    rim: 330,
    top: 20,
  },
  'upright, the bike going right across it': {
    W: 1350,
    H: 1800,
    wheels: [round(290, 1444, 242), round(1010, 1540, 262, 0.98)],
    rim: 225,
    top: 890,
  },
  'a wheel cut off by its lower edge': {
    W: 1800,
    H: 1350,
    wheels: [round(420, 1010, 300), round(1350, 1100, 330)],
    rim: 270,
    top: 330,
  },
};

/** Screens, and how much of each the words at the top and the bottom take. */
const SCREENS: Record<string, Room> = {
  'a tall phone': { W: 390, H: 844, head: 168, foot: 178 },
  'a phone': { W: 390, H: 664, head: 106, foot: 166 },
  'a phone, in another app': { W: 390, H: 610, head: 96, foot: 166 },
  'a small phone': { W: 360, H: 640, head: 100, foot: 166 },
  'a phone, the bike being the rider’s own': { W: 390, H: 664, head: 60, foot: 166, bar: true },
  'the same, in another app': { W: 390, H: 610, head: 60, foot: 166, bar: true },
  'a pane': { W: 700, H: 800, head: 150, foot: 176 },
  // where the words stand beside the bike, its part of the screen
  'a small laptop': { W: 614, H: 768, head: 24, foot: 48, short: 0 },
  'a desktop': { W: 768, H: 800, head: 24, foot: 48, short: 0 },
  'a large desktop': { W: 1152, H: 1080, head: 24, foot: 48, short: 0 },
  // where the wheels do as well
  'a phone on its side': { W: 473, H: 390, head: 64, foot: 8, alone: true },
  'the same, the bike being the rider’s own': { W: 473, H: 340, head: 50, foot: 8, alone: true, bar: true },
  'a small phone on its side': { W: 337, H: 330, head: 84, foot: 8, alone: true },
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

    // the bike is on the screen, and under the words at the top, or at least on the screen where there are none
    expect(sx(left.cx - left.rx)).toBeGreaterThanOrEqual(-0.5);
    expect(sx(right.cx + right.rx)).toBeLessThanOrEqual(room.W + 0.5);
    expect(sy(bike.top)).toBeGreaterThanOrEqual(room.bar || room.short === 0 ? -0.5 : room.head - 12.5);
    // there is photo wherever photo is shown, and as much beside it on one side as on the other
    expect(at.x).toBeLessThanOrEqual(at.left + 0.5);
    expect(sx(bike.W)).toBeGreaterThanOrEqual(at.right - 0.5);
    expect(at.left).toBeCloseTo(room.W - at.right);
    expect(at.y).toBeLessThanOrEqual(at.from + 0.5);
    expect(sy(bike.H)).toBeGreaterThanOrEqual(at.edge - 0.5);
    // its sides are where a pixel of the screen begins, so that nothing shows past them
    for (const side of [at.from, at.edge, at.left, at.right]) expect(side).toBe(Math.round(side));
    // the two buttons on the photo's edge are on the screen too
    expect(at.edge + 18).toBeLessThanOrEqual(room.H - room.foot);
    if (room.alone) return;
    // the row of wheels stands clear of them, and of the words under it
    expect(at.stand).toBeGreaterThan(at.edge + 24);
    expect(at.stand + at.wheel).toBeLessThan(room.H - room.foot);
    expect(at.wheel).toBeGreaterThanOrEqual(70);
    // and none of them is so large that a wide screen has fewer than five
    expect(at.wheel).toBeLessThanOrEqual(mostFor(room.W));
  });

  it('makes the bike as wide as a phone, and shows the ground it stands on', () => {
    for (const photo of ['upright, square on', 'upright, the front wheel nearer'])
      for (const screen of ['a tall phone', 'a phone', 'a phone, in another app']) {
        const bike = PHOTOS[photo];
        const at = arrange(SCREENS[screen], bike);
        const [left, right] = bike.wheels;
        const across = (right.cx + right.rx - left.cx + left.rx) * at.k;
        expect(across, `${photo}, on ${screen}`).toBeGreaterThan(390 * 0.8);
        const lowest = Math.max(left.cy + left.ry, right.cy + right.ry);
        const ground = at.edge - (at.y + lowest * at.k);
        expect(ground, `${photo}, on ${screen}`).toBeGreaterThan(5);
        expect(ground, `${photo}, on ${screen}`).toBeLessThan(14);
      }
  });

  it('shows the photo from the top of the screen where it is tall enough, and under the bar where not', () => {
    const own = SCREENS['a phone, the bike being the rider’s own'];
    expect(arrange(own, PHOTOS['upright, square on']).from).toBe(0);
    const lying = arrange(own, PHOTOS['lying, the bike filling it']);
    expect(lying.from).toBe(own.head);
    expect(lying.y).toBeCloseTo(own.head);
  });

  it('ends where the photo does, where a wheel is cut off by its lower edge', () => {
    const at = arrange(SCREENS['a phone'], PHOTOS['a wheel cut off by its lower edge']);
    expect(at.edge).toBeCloseTo(at.y + 1350 * at.k, -0.4);
  });

  it('sets the row at the scale of the bike where there is room for it', () => {
    const at = arrange(SCREENS['a tall phone'], PHOTOS['upright, the front wheel nearer']);
    expect(at.wheel).toBeCloseTo(2 * 190 * at.k, 0);
  });

  it('has a rider’s photo go on behind the bar where it would otherwise be small', () => {
    const own = SCREENS['a phone, the bike being the rider’s own'];
    const at = arrange(own, PHOTOS['upright, the bike filling it, from an angle']);
    expect(at.from).toBe(0);
    expect(at.right - at.left).toBeGreaterThan(390 * 0.6);
    // and where the row can spare the height, it reaches both sides
    const tall = arrange({ ...own, H: 844 }, PHOTOS['upright, the bike filling it, from an angle']);
    expect([tall.left, tall.right]).toEqual([0, 390]);
    // one with wall to spare goes up behind the bar no further than it takes to do so
    const across = PHOTOS['upright, the bike going right across it'];
    const top = (H: number) => {
      const { k, y, left, right } = arrange({ ...own, H, foot: 191 }, across);
      expect([left, right], `${H} high`).toEqual([0, 390]);
      return y + k * across.top;
    };
    expect(top(664)).toBeGreaterThan(own.head - 13);
    expect(top(610)).toBeLessThan(own.head - 13);
    expect(top(610)).toBeGreaterThan(0);
  });

  it('has a rider’s photo reach both sides of a phone, and leaves no sliver of floor beside any', () => {
    for (const { screen, photo, room, bike } of each) {
      const at = arrange(room, bike);
      const name = `${photo}, on ${screen}`;
      if (room.bar && !room.alone && !photo.includes('angle'))
        expect([at.left, at.right], name).toEqual([0, room.W]);
      if (!room.alone) expect(at.left === 0 || at.left > 11, `${name}: ${at.left}`).toBe(true);
    }
  });

  it('has all the height for the bike where the wheels stand beside it', () => {
    const room = SCREENS['a phone on its side'];
    const bike = PHOTOS['upright, the front wheel nearer'];
    const { k, edge } = arrange(room, bike);
    expect(edge).toBe(390 - 8 - 18);
    const [left, right] = bike.wheels;
    expect((right.cx + right.rx - left.cx + left.rx) * k).toBeGreaterThan(473 * 0.6);

    // and there the wheels are over the words, with floor over and under them
    for (const [W, H, foot] of [
      [371, 390, 200],
      [330, 330, 200],
      [371, 290, 200],
      [440, 500, 200],
    ]) {
      const { wheel, stand } = rowBeside({ W, H, foot });
      const what = `${W} by ${H}`;
      expect(wheel, what).toBeGreaterThanOrEqual(60);
      // no larger than leaves two others whole beside it
      expect(wheel, what).toBeLessThanOrEqual(0.3 * W);
      expect(stand, what).toBeGreaterThanOrEqual(8);
      expect(H - foot - (stand + wheel), what).toBeGreaterThanOrEqual(8);
    }
  });

  it('keeps a bike with nothing behind it clear of the words, as its picture may begin anywhere', () => {
    // one that nearly has the room: its photo would have to begin a few pixels lower than the screen does
    const bike: BikeIn = {
      W: 1800,
      H: 1296,
      wheels: [round(414, 872, 333, 1), round(1384, 872, 333, 1)],
      rim: 315,
      top: 211,
    };
    const screen = SCREENS['a phone on its side'];
    const [photo, cutOut] = [arrange(screen, bike), arrange({ ...screen, cutOut: true }, bike)];
    expect(photo.y).toBeLessThanOrEqual(0);
    expect(photo.k * bike.top).toBeLessThan(screen.head);
    expect(cutOut.y + cutOut.k * bike.top).toBeGreaterThanOrEqual(screen.head - 1);
    // it is as large as it was, and the two buttons on its edge still have their place
    expect(cutOut.k).toBe(photo.k);
    expect(cutOut.edge + 18 + screen.foot).toBeLessThanOrEqual(screen.H);
    // with room to spare above it, it is where any other is
    const roomy = SCREENS['a desktop'];
    expect(arrange({ ...roomy, cutOut: true }, bike)).toEqual(arrange(roomy, bike));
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
