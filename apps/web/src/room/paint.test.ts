import { describe, expect, it } from 'vitest';
import type { Arranged, BikeIn } from './arrange.ts';
import { shadesOf } from './paint.ts';
import { AS_PHOTOGRAPHED } from './workshop.ts';

describe('the shade of a bike that stands in the room', () => {
  const bike: BikeIn = {
    W: 1500,
    H: 1000,
    wheels: [
      { cx: 360, cy: 600, rx: 260, ry: 270 },
      { cx: 1140, cy: 590, rx: 260, ry: 270 },
    ],
    rim: 250,
    top: 0,
  };
  const at = { k: 0.25, x: 10, y: -20 } as Arranged;

  it('is under each tyre, on the floor it stands on', () => {
    const [, rear, front] = shadesOf(bike, at, AS_PHOTOGRAPHED);
    expect([rear.x, rear.y]).toEqual([10 + 90, -20 + 0.25 * 870]);
    expect([front.x, front.y]).toEqual([10 + 285, -20 + 0.25 * 860]);
  });

  it('goes up to a lower tyre, and stays under the one beside it that is as it was', () => {
    const [, was, still] = shadesOf(bike, at, AS_PHOTOGRAPHED);
    const [, rear, front] = shadesOf(bike, at, { parts: [], lifts: [16, 0] });
    expect(rear.y).toBe(was.y - 4);
    expect(front.y).toBe(still.y);
  });

  it('runs along the whole bike, and a little past it', () => {
    const [all] = shadesOf(bike, at, AS_PHOTOGRAPHED);
    expect(all.dark).toBe('far');
    expect(all.x - all.rx).toBeLessThan(10 + 0.25 * 100);
    expect(all.x + all.rx).toBeGreaterThan(10 + 0.25 * 1400);
  });
});
