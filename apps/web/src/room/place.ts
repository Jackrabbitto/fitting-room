import type { BikeMeasure, BikeReading, WheelReading } from '@fitting-room/core';
import type { BikeIn, Round } from './arrange.ts';

/*
 * Where the bike is in its photo, from what was measured there: what the layout goes by, and what the
 * wheels are cut along. Nothing here knows about the page, so that a sample's can be worked out beforehand.
 */

/** A tyre's outline as it lies in the photo: an ellipse, `q` as wide as it is tall, turned by `phi`. */
export interface Ring {
  cx: number;
  cy: number;
  r: number;
  q: number;
  phi: number;
}

const ringOf = ({ tyre, inner, shape }: WheelReading): Ring => ({
  cx: (tyre ?? inner).cx,
  cy: (tyre ?? inner).cy,
  r: tyre?.r ?? inner.r * 1.3,
  ...shape,
});

const roundOf = ({ cx, cy, r, q, phi }: Ring): Round => ({
  cx,
  cy,
  rx: r * Math.hypot(q * Math.cos(phi), Math.sin(phi)),
  ry: r * Math.hypot(q * Math.sin(phi), Math.cos(phi)),
});

export const ringsOf = ({ left, right }: BikeReading): readonly [Ring, Ring] => [ringOf(left), ringOf(right)];

/** How far above the middle of its wheels a bike reaches, in tyre radii, where nobody has measured it. */
const REACHES = 2.3;

/**
 * The bike as the layout needs it.
 *
 * @param top the highest it reaches in the photo, where that is known
 */
export function bikeIn(
  { W, H }: { W: number; H: number },
  reading: BikeReading,
  measure: BikeMeasure,
  top?: number,
): BikeIn {
  const [left, right] = ringsOf(reading);
  return {
    W,
    H,
    wheels: [roundOf(left), roundOf(right)],
    rim: (measure.left.edge.r + measure.right.edge.r) / 2,
    cut: reading.left.tyre !== null && reading.right.tyre !== null,
    top: Math.max(0, top ?? Math.min(left.cy - REACHES * left.r, right.cy - REACHES * right.r)),
  };
}

/** A photo in which no wheel has been found yet: about where a bike is in most, or all of it. */
export function guessIn({ W, H }: { W: number; H: number }, all: boolean): BikeIn {
  if (all) {
    const r = Math.min(W, H) / 4;
    const at = (cx: number) => ({ cx, cy: H - r, rx: r, ry: r });
    return { W, H, wheels: [at(r), at(W - r)], rim: r, cut: false, top: 0 };
  }
  const r = 0.17 * W;
  const at = (cx: number) => ({ cx, cy: Math.min(H - 1.2 * r, 0.76 * H), rx: r, ry: r });
  const wheels = [at(0.23 * W), at(0.77 * W)] as const;
  return { W, H, wheels, rim: 0.88 * r, cut: false, top: Math.max(0, wheels[0].cy - REACHES * r) };
}
