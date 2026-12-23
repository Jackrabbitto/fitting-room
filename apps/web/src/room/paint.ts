import type { Arranged } from './arrange.ts';
import type { Ring } from './place.ts';
import type { Fitting } from './workshop.ts';

/*
 * The bike standing out of its photo, painted on a canvas: the photo down to its edge, and below that the
 * wheels alone, cut along their own tyres. The screen uses it, and so does the picture a rider keeps.
 */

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
