import type { Arranged } from './arrange.ts';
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
