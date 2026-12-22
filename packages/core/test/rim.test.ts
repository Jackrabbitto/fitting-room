import { describe, expect, it } from 'vitest';
import {
  prepareRim,
  renderRim,
  rimLimits,
  toPhoto,
  toRound,
  type FrontMask,
  type RimWheel,
} from '../src/index.ts';

/*
 * A rim made deeper or shallower on a wheel that is an ellipse at a slant, with the line where
 * tyre meets rim a little off the centre of the rim's inner edge: what a real photo shows.
 */

const W = 420;
const H = 400;
const WALL = 180;
const RIM = 60;
const TYRE = 25;

const wheel: RimWheel = {
  shape: { q: 0.9, phi: (20 * Math.PI) / 180 },
  cx: 205,
  cy: 198,
  inner: 110,
  edge: { cx: 207, cy: 198.7, r: 150 },
};
const TYRE_R = 165;

/** Where a pixel is in the wheel's round space, about the wheel's centre and about the outer edge's. */
function place(x: number, y: number) {
  const m = toRound(wheel.shape);
  const at = (cx: number, cy: number) => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    return Math.hypot(m.a * dx + m.b * dy, m.c * dx + m.d * dy);
  };
  return { fromCentre: at(wheel.cx, wheel.cy), fromEdge: at(wheel.edge.cx, wheel.edge.cy) };
}

/** How far a pixel is from a pale bar that crosses the wheel below its hub, the way a chain stay does. */
const fromBar = (x: number, y: number) => Math.abs(y - (0.35 * (x - 205) + 250)) / Math.hypot(1, 0.35);
const BAR = 240;

/** A grey wall, a darker rim between the two rings, a black tyre beyond, and the pale bar across them. */
function picture(): Uint8ClampedArray {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = place(x, y);
      let v = WALL;
      if (p.fromEdge <= wheel.edge.r && p.fromCentre >= wheel.inner) v = RIM;
      else if (p.fromEdge > wheel.edge.r && p.fromEdge <= TYRE_R) v = TYRE;
      if (fromBar(x + 0.5, y + 0.5) < 3) v = BAR;
      const o = (y * W + x) * 4;
      px[o] = v;
      px[o + 1] = v;
      px[o + 2] = v;
      px[o + 3] = 255;
    }
  }
  return px;
}

const photo = picture();
const layer = prepareRim(photo, W, H, wheel);
const red = (box: Uint8ClampedArray, x: number, y: number) =>
  box[((y - layer.y0) * layer.w + (x - layer.x0)) * 4];
const draw = (inner: number, l = layer) => {
  const box = new Uint8ClampedArray(l.orig);
  renderRim(l, inner, box);
  return box;
};

describe('a rim redrawn on a slanted wheel', () => {
  it('lists the wheel’s pixels inside a box that holds the whole rim and no more than it needs', () => {
    expect(layer.x0).toBeGreaterThan(wheel.edge.cx - wheel.edge.r - 4);
    expect(layer.x0 + layer.w).toBeLessThan(wheel.edge.cx + wheel.edge.r + 4);
    expect(layer.n).toBeGreaterThan(0);
    expect(layer.n).toBeLessThan(layer.w * layer.h);
  });

  it('changes no pixel when asked for the depth the photo already has', () => {
    expect(draw(wheel.inner)).toEqual(layer.orig);
  });

  it('writes nothing outside the line where tyre meets rim, whatever the depth', () => {
    for (const inner of [80, 95, 125, 140]) {
      const box = draw(inner);
      for (let y = layer.y0; y < layer.y0 + layer.h; y += 3) {
        for (let x = layer.x0; x < layer.x0 + layer.w; x += 3) {
          if (place(x, y).fromEdge > wheel.edge.r + 1) expect(red(box, x, y)).toBe(red(layer.orig, x, y));
        }
      }
    }
  });

  it('puts a deeper rim’s inner edge where it was asked for, all the way round', () => {
    const inner = 85;
    const box = draw(inner);
    for (let y = layer.y0; y < layer.y0 + layer.h; y += 2) {
      for (let x = layer.x0; x < layer.x0 + layer.w; x += 2) {
        if (fromBar(x, y) < 14) continue; // the bar is looked at below
        const p = place(x, y);
        if (p.fromEdge > wheel.edge.r - 2) continue;
        if (p.fromCentre > inner + 1.5) expect(red(box, x, y), `rim at ${x},${y}`).toBeLessThan(80);
        if (p.fromCentre < inner - 1.5 && p.fromCentre > layer.rf)
          expect(red(box, x, y), `wall at ${x},${y}`).toBe(WALL);
      }
    }
  });

  it('puts a shallower rim’s inner edge where it was asked for, and shows wall where rim was', () => {
    const inner = 130;
    const box = draw(inner);
    for (let y = layer.y0; y < layer.y0 + layer.h; y += 2) {
      for (let x = layer.x0; x < layer.x0 + layer.w; x += 2) {
        if (fromBar(x, y) < 14) continue;
        const p = place(x, y);
        if (p.fromEdge > wheel.edge.r - 2) continue;
        if (p.fromCentre > inner + 1.5) expect(red(box, x, y), `rim at ${x},${y}`).toBeLessThan(80);
        if (p.fromCentre < inner - 1.5 && p.fromCentre > layer.rf + 2)
          expect(red(box, x, y), `wall at ${x},${y}`).toBeGreaterThan(170);
      }
    }
  });

  it('keeps whatever stands in front of the wheel exactly as photographed', () => {
    // the bar, marked as in front, in the unrolled form the morph takes: directions by radii
    const nTheta = 1440;
    const nR = 200;
    const a = new Uint8Array(nTheta * nR);
    const back = toPhoto(wheel.shape);
    for (let j = 0; j < nTheta; j++) {
      const th = (2 * Math.PI * j) / nTheta;
      for (let r = 0; r < nR; r++) {
        const ux = r * Math.cos(th);
        const uy = r * Math.sin(th);
        const x = wheel.cx + back.a * ux + back.b * uy;
        const y = wheel.cy + back.c * ux + back.d * uy;
        if (fromBar(x, y) < 4.5) a[j * nR + r] = 255;
      }
    }
    const front: FrontMask = { nTheta, rFrom: 0, nR, a };
    const masked = draw(85, prepareRim(photo, W, H, wheel, front));
    const bare = draw(85);
    let onBar = 0;
    let kept = 0;
    let lostWithout = 0;
    for (let y = layer.y0; y < layer.y0 + layer.h; y++) {
      for (let x = layer.x0; x < layer.x0 + layer.w; x++) {
        const p = place(x, y);
        if (p.fromEdge > wheel.edge.r - 2 || p.fromCentre < 87 || fromBar(x + 0.5, y + 0.5) > 1.5) continue;
        onBar++;
        if (red(masked, x, y) === BAR) kept++;
        if (red(bare, x, y) < 200) lostWithout++;
      }
    }
    // every pixel of the bar over the new rim is still the bar
    expect(onBar).toBeGreaterThan(100);
    expect(kept).toBe(onBar);
    // without the mask, the new rim is drawn over much of it
    expect(lostWithout).toBeGreaterThan(onBar * 0.2);
    // and the bar is not smeared round the rim: a little way off it, the rim is rim
    for (let x = 150; x <= 260; x += 10) {
      const y = Math.round(0.35 * (x - 205) + 250 + 16);
      const p = place(x, y);
      if (p.fromCentre > 90 && p.fromEdge < wheel.edge.r - 3)
        expect(red(masked, x, y), `beside the bar at ${x},${y}`).toBeLessThan(90);
    }
  });

  it('will not draw a rim with no depth, nor one that reaches the hub', () => {
    const { least, most } = rimLimits(layer);
    expect(least).toBeGreaterThan(layer.rf);
    expect(most).toBeLessThan(wheel.edge.r);
    expect(draw(most + 50)).toEqual(draw(most));
    expect(draw(least - 50)).toEqual(draw(least));
  });
});
