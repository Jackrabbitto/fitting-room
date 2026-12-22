import { describe, expect, it } from 'vitest';
import { rulerTicks } from './ruler.ts';

// The sample bike at 1600 pixels wide: 0.84 pixels per millimetre, axles 990 mm apart.
const s = 1600 / 1905;
const rear = { cx: 800 - 495 * s, ro: 317 * s, sx: 1 };
const front = { cx: 800 + 495 * s, ro: 317 * s, sx: 1 };

describe('the ruler under the photo', () => {
  it('puts zero under the rear axle and counts real millimetres toward the front', () => {
    const width = 358;
    const ticks = rulerTicks(rear, front, 1600, width);
    const labelled = ticks.filter((t) => t.label !== undefined);
    const zero = labelled.find((t) => t.label === 0);
    expect(zero?.x).toBeCloseTo((rear.cx * width) / 1600, 0);
    const thousand = labelled.find((t) => t.label === 1000);
    // 1000 mm from the rear axle is 10 mm past the front axle
    expect(thousand?.x).toBeCloseTo(((front.cx + 10 * s) * width) / 1600, 0);
  });

  it('ticks every 50 mm, longer every 100 and 200', () => {
    const ticks = rulerTicks(rear, front, 1600, 800);
    const gaps = ticks.slice(1).map((t, i) => t.x - ticks[i].x);
    for (const gap of gaps) expect(gap).toBeCloseTo((50 * s * 800) / 1600, 0);
    expect(new Set(ticks.map((t) => t.length))).toEqual(new Set([4, 7, 10]));
  });

  it('counts the other way when the bike faces left', () => {
    const ticks = rulerTicks(front, rear, 1600, 800); // rear wheel on the right
    const labels = ticks.filter((t) => t.label !== undefined);
    const leftmost = labels[0];
    const rightmost = labels[labels.length - 1];
    expect(leftmost.label).toBeGreaterThan(rightmost.label as number);
  });

  it('allows for a squeezed photo', () => {
    // 6% narrow: the axles are closer in the picture, but still 990 mm apart.
    const sx = 0.94;
    const r = { cx: 800 - 495 * s * sx, ro: 317 * s, sx };
    const f = { cx: 800 + 495 * s * sx, ro: 317 * s, sx };
    const ticks = rulerTicks(r, f, 1600, 1600);
    const at = (label: number) => ticks.find((t) => t.label === label)?.x as number;
    expect(at(800) - at(0)).toBeCloseTo(800 * s * sx, 0);
  });

  it('draws nothing before it knows its width', () => {
    expect(rulerTicks(rear, front, 1600, 0)).toEqual([]);
  });
});
