import { WHEELSETS, type Wheelset } from '@fitting-room/catalogue';
import { readyPicture, type ReadyPicture } from '@fitting-room/core';
import { loadManifest, photoUrl, type WheelPhoto, type WheelsetPhotos } from '../photo/manifest.ts';

/*
 * The wheels that can be tried on: those whose maker's own picture this build carries. A wheel
 * with no picture is not offered, because all that could be shown of it is its depth.
 */

export interface WheelChoice {
  set: Wheelset;
  photos: WheelsetPhotos;
  /** The small picture on its card. */
  card: string;
}

export async function loadWheels(): Promise<WheelChoice[]> {
  const manifest = await loadManifest();
  if (!manifest) return [];
  return WHEELSETS.flatMap((set) => {
    const photos = manifest.wheels[set.id];
    return photos ? [{ set, photos, card: photoUrl(photos.card ?? photos.rear.image) }] : [];
  });
}

const ready = new Map<string, Promise<ReadyPicture>>();
/**
 * How many are kept ready: three pairs. Each takes some twenty-five megabytes, and a phone
 * closes a page that keeps all of them.
 */
const KEPT_READY = 6;

/** A wheel's picture, fetched and made ready, or as it was the last time it was asked for not long ago. */
export function wheelPicture(photo: WheelPhoto): Promise<ReadyPicture> {
  let one = ready.get(photo.image);
  if (one) {
    // the last asked for goes to the back of the queue to be let go
    ready.delete(photo.image);
    ready.set(photo.image, one);
  } else {
    one = (async () => {
      const img = new Image();
      img.decoding = 'async';
      img.src = photoUrl(photo.image);
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const c = canvas.getContext('2d', { willReadFrequently: true });
      if (!c) throw new Error('This device could not open a drawing surface.');
      c.drawImage(img, 0, 0);
      const k = img.naturalWidth / photo.size;
      return readyPicture({
        w: canvas.width,
        h: canvas.height,
        px: c.getImageData(0, 0, canvas.width, canvas.height).data,
        cx: photo.cx * k,
        cy: photo.cy * k,
        rimOut: photo.rimOut * k,
        rimIn: photo.rimIn * k,
      });
    })();
    one.catch(() => ready.delete(photo.image)); // a dropped connection: the next pick tries again
    ready.set(photo.image, one);
    for (const image of ready.keys()) {
      if (ready.size <= KEPT_READY) break;
      ready.delete(image);
    }
  }
  return one;
}
