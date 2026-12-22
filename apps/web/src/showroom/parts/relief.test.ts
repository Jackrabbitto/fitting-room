import { describe, expect, it } from 'vitest';
import { frameSkeleton } from '@fitting-room/core';
import { SIZES } from '../spec.ts';
import { depthIn, reliefGeometry } from './relief.ts';

/* A photo's outline made solid: thick where the outline is, flat at its edge, parted round the wheels. */

describe('how far inside an outline each cell is', () => {
  it('is nothing outside, one at the edge and more toward the middle', () => {
    const w = 9;
    const mask = new Uint8Array(w * w);
    for (let y = 2; y < 7; y++) for (let x = 2; x < 7; x++) mask[y * w + x] = 1;
    const d = depthIn(mask, w, w);
    expect(d[0]).toBe(0);
    expect(d[2 * w + 2]).toBe(1);
    expect(d[4 * w + 4]).toBe(3);
    expect(d[4 * w + 2]).toBe(1);
  });
});

describe('a solid made from an outline', () => {
  const s = frameSkeleton(SIZES[4].geometry);
  // a bar across the picture: 400 px long, 40 px tall, at 2 px per millimetre, far from any wheel
  const step = 4;
  const cols = 201;
  const rows = 101;
  const alpha = new Uint8Array(cols * rows);
  for (let r = 45; r <= 55; r++) for (let c = 50; c <= 150; c++) alpha[r * cols + c] = 255;
  const place = { pxPerMm: 2, squash: 1, rear: { cx: 2000, cy: 200 }, front: { cx: 4000, cy: 200 } };
  const g = reliefGeometry(alpha, cols, rows, step, { width: 800, height: 400 }, place, s, 338);
  const p = g.getAttribute('position');

  it('is as wide across as the outline is tall, up to its limit, and flat at its edge', () => {
    let most = 0;
    for (let i = 0; i < p.count; i++) most = Math.max(most, Math.abs(p.getZ(i)));
    // the bar is 20 mm tall: 10 mm from edge to middle, so about 3.4 * sqrt(10) each side
    expect(most).toBeGreaterThan(8);
    expect(most).toBeLessThan(13);
    // it is the same either side of the bike's centre plane
    let sum = 0;
    for (let i = 0; i < p.count; i++) sum += p.getZ(i);
    expect(Math.abs(sum)).toBeLessThan(1e-3);
  });

  it('sits where the photo’s scale and wheel put it, in millimetres', () => {
    let left = Infinity;
    let right = -Infinity;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getZ(i)) > 1) {
        left = Math.min(left, p.getX(i));
        right = Math.max(right, p.getX(i));
      }
    }
    // 400 px at 2 px per millimetre, less the flat cells at its ends
    expect(right - left).toBeGreaterThan(180);
    expect(right - left).toBeLessThan(204);
    expect(left).toBeCloseTo(s.rearAxle.x + (50 * step - 2000) / 2, -1);
  });

  it('parts into two round a wheel, clear of the tyre', () => {
    // the same bar laid across the rear wheel's centre
    const through = { ...place, rear: { cx: 400, cy: 200 } };
    const parted = reliefGeometry(alpha, cols, rows, step, { width: 800, height: 400 }, through, s, 338);
    const q = parted.getAttribute('position');
    let nearest = Infinity;
    for (let i = 0; i < q.count; i++) nearest = Math.min(nearest, Math.abs(q.getZ(i)));
    expect(nearest).toBeGreaterThan(14 + 2); // a 28 mm tyre is 14 mm each side of the plane
  });
});
