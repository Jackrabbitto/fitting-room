import type { Arranged, BikeIn } from './arrange.ts';
import type { Fitting } from './workshop.ts';

/* The bike in its photo, painted on a canvas: for the screen, and for the picture a rider keeps. */

export interface Scene {
  /** The photo as it was taken, on a canvas of its own size. */
  photo: HTMLCanvasElement;
  at: Arranged;
  /** The wheels on it. */
  on: Fitting;
}

/** Paints the bike. The canvas's units are the screen's: whoever has more pixels to give scales it first. */
export function paint(c: CanvasRenderingContext2D, { photo, at, on }: Scene) {
  c.save();
  c.beginPath();
  c.rect(at.left, at.from, at.right - at.left, at.edge - at.from);
  c.clip();
  c.translate(at.x, at.y);
  c.scale(at.k, at.k);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(photo, 0, 0);
  for (const { image, x, y } of on.parts) c.drawImage(image, x, y);
  c.restore();
}

/** A soft dark round on the floor: where its middle is, how far it reaches, and how dark it is there. */
export interface Shade {
  x: number;
  y: number;
  rx: number;
  ry: number;
  dark: 'near' | 'far';
}

/**
 * What a bike throws on the floor that stands in the room itself, as its maker pictures it: a little under
 * each tyre, and faintly all the way along.
 */
export function shadesOf({ wheels }: BikeIn, { k, x, y }: Arranged, { lifts }: Fitting): Shade[] {
  const [left, right] = wheels.map(({ cx, cy, rx, ry }, i) => ({
    at: x + k * cx,
    floor: y + k * (cy + ry - lifts[i]),
    r: k * rx,
  }));
  const [from, to] = [left.at - 1.1 * left.r, right.at + 1.1 * right.r];
  return [
    { x: (from + to) / 2, y: (left.floor + right.floor) / 2, rx: (to - from) / 2, ry: 15, dark: 'far' },
    { x: left.at, y: left.floor, rx: 0.62 * left.r, ry: 6.5, dark: 'near' },
    { x: right.at, y: right.floor, rx: 0.62 * right.r, ry: 6.5, dark: 'near' },
  ];
}
