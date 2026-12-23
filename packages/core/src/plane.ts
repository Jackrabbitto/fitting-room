import type { WheelMeasure } from './measure.ts';
import type { WheelReading } from './read.ts';
import { toPhoto, toRound, type Shape } from './shape.ts';

/*
 * The bike's own plane.
 *
 * Every bike is much the same drawing: the bottom bracket is about 400 mm ahead of the rear hub and
 * 70 mm below it, the fork rises and leans back from the front hub to a crown some 340 mm up. In
 * millimetres in the bike's plane, forward and up from a hub, those places are known before the
 * photo is looked at. A wheel's shape and scale carry them onto the photo.
 */
export interface Plane {
  /** Millimetres forward of the wheel's hub and up from it, to photo pixels. */
  toPhoto(x: number, y: number): [number, number];
  /** Photo pixels to millimetres forward of the hub and up from it. */
  fromPhoto(px: number, py: number): [number, number];
  /** Photo pixels per millimetre along the wheel's long axis. */
  pxPerMm: number;
}

/**
 * A wheel's own plane told from the wheel alone: up is up in the photo, and forward is square to
 * it. For a front wheel that is turned, whose plane is not the bike's, and for a wheel whose
 * partner has not been found.
 *
 * @param faces 1 when the bike points right in the photo, -1 when it points left
 */
export function planeOf(
  wheel: { cx: number; cy: number; shape: Shape },
  pxPerMm: number,
  faces: 1 | -1 = 1,
): Plane {
  const round = toRound(wheel.shape);
  const back = toPhoto(wheel.shape);
  let ux = -round.b;
  let uy = -round.d;
  const len = Math.hypot(ux, uy) || 1;
  ux /= len;
  uy /= len;
  let fx = -uy;
  let fy = ux;
  if ((back.a * fx + back.b * fy) * faces < 0) {
    fx = -fx;
    fy = -fy;
  }
  return frame(wheel.cx, wheel.cy, wheel.shape, pxPerMm, [fx, fy], [ux, uy]);
}

/**
 * The plane through one wheel.
 *
 * @param other the bike's other wheel, which says which way is level
 * @param front whether this is the front wheel: forward is away from the other one if so
 */
export function planeAt(
  wheel: WheelReading,
  measure: Pick<WheelMeasure, 'pxPerMm'>,
  other: WheelReading,
  front: boolean,
): Plane {
  const k = measure.pxPerMm;
  const ox = wheel.inner.cx;
  const oy = wheel.inner.cy;
  const back = toPhoto(wheel.shape);
  const round = toRound(wheel.shape);
  // forward, as a direction in round space: along the line of the hubs
  const sign = front ? 1 : -1;
  const dx = (ox - other.inner.cx) * sign;
  const dy = (oy - other.inner.cy) * sign;
  let fx = round.a * dx + round.b * dy;
  let fy = round.c * dx + round.d * dy;
  const len = Math.hypot(fx, fy) || 1;
  fx /= len;
  fy /= len;
  // up: square to forward, on whichever side is up in the photo
  let ux = fy;
  let uy = -fx;
  if (back.c * ux + back.d * uy > 0) {
    ux = -ux;
    uy = -uy;
  }
  return frame(ox, oy, wheel.shape, k, [fx, fy], [ux, uy]);
}

/** A plane from its middle, its shape and scale, and which way is forward and up in round space. */
function frame(
  ox: number,
  oy: number,
  shape: Shape,
  k: number,
  [fx, fy]: readonly [number, number],
  [ux, uy]: readonly [number, number],
): Plane {
  const back = toPhoto(shape);
  const round = toRound(shape);
  return {
    pxPerMm: k,
    toPhoto(x, y) {
      const rx = (fx * x + ux * y) * k;
      const ry = (fy * x + uy * y) * k;
      return [ox + back.a * rx + back.b * ry, oy + back.c * rx + back.d * ry];
    },
    fromPhoto(px, py) {
      const x = px - ox;
      const y = py - oy;
      const rx = (round.a * x + round.b * y) / k;
      const ry = (round.c * x + round.d * y) / k;
      return [rx * fx + ry * fy, rx * ux + ry * uy];
    },
  };
}
