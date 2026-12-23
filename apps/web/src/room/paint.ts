import type { BikeMeasure, BikeReading, WheelReading } from '@fitting-room/core';
import type { Arranged, BikeIn, Round } from './arrange.ts';
import type { Fitting } from './workshop.ts';

/*
 * The bike standing out of its photo, painted on a canvas: the photo down to its edge, and below that the
 * wheels alone, cut along their own tyres. The screen uses it, and so does the picture a rider keeps.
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

export interface Scene {
  /** The photo as it was taken, on a canvas of its own size. */
  photo: HTMLCanvasElement;
  at: Arranged;
  rings: readonly [Ring, Ring] | null;
  /** The wheels on it. */
  on: Fitting;
}

/** Paints the bike. The canvas's units are the screen's: whoever has more pixels to give scales it first. */
export function paint(c: CanvasRenderingContext2D, { photo, at, rings, on }: Scene) {
  c.save();
  const outline = new Path2D();
  outline.rect(at.left, at.from, at.right - at.left, at.edge - at.from);
  rings?.forEach((ring, i) => {
    if (!at.out[i]) return;
    const r = (ring.r + on.beyond[i ? 'right' : 'left']) * at.k;
    const [cx, cy] = [at.x + ring.cx * at.k, at.y + ring.cy * at.k];
    outline.moveTo(cx + r * ring.q * Math.cos(ring.phi), cy + r * ring.q * Math.sin(ring.phi));
    outline.ellipse(cx, cy, r * ring.q, r, ring.phi, 0, Math.PI * 2);
  });
  c.clip(outline);
  c.translate(at.x, at.y);
  c.scale(at.k, at.k);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(photo, 0, 0);
  for (const { image, x, y } of on.parts) c.drawImage(image, x, y);
  c.restore();
}
