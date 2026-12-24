import { wholeWheel, type BikeStudy } from '@fitting-room/core';
import type { WorkingPhoto } from '../tryon/photo.ts';
import { rimWheel } from '../tryon/reading.ts';

/*
 * The bike's own wheel out of its photo, set straight and whole: how it stands in the row where there is no
 * maker's picture of it, or nobody has said which it is.
 */

/** Fine enough for the largest a wheel gets there. */
const ACROSS = 480;

export function cutOut(
  photo: WorkingPhoto,
  { bike, measure, front, facesLeft }: BikeStudy,
): string | undefined {
  // the front one has less of the bike before it, and what it has shows what to take out
  const [side, other] = facesLeft ? (['left', 'right'] as const) : (['right', 'left'] as const);
  const { pixels, W, H } = photo.finer ?? photo;
  const { px } = wholeWheel(
    { px: pixels.data, W, H, k: photo.W / W },
    rimWheel(bike[side], measure[side]),
    front.front,
    ACROSS,
    bike[other].inner,
  );
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ACROSS;
  const c = canvas.getContext('2d');
  if (!c) return undefined;
  c.putImageData(new ImageData(px, ACROSS, ACROSS), 0, 0);
  return canvas.toDataURL('image/png');
}
