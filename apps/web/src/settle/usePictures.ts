import { useEffect, useState } from 'react';
import type { Pictures } from '../tryon/fit.ts';
import { wheelPicture, type WheelChoice } from '../tryon/pictures.ts';

/** The pictures of the wheels that are wanted, as they arrive, in the order they are wanted. */
export function usePictures(wanted: readonly WheelChoice[]): {
  pictures: Readonly<Record<string, Pictures>>;
  /** Whether one could not be fetched, and the way to ask for it again. */
  missing: boolean;
  again: () => void;
} {
  const [pictures, setPictures] = useState<Record<string, Pictures>>({});
  const [missing, setMissing] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      let failed = false;
      for (const { set, photos } of wanted) {
        try {
          const [rear, front] = await Promise.all([wheelPicture(photos.rear), wheelPicture(photos.front)]);
          if (!live) return;
          setPictures((was) => {
            // only what is wanted is held: each pair is some fifty megabytes
            const held = wanted.flatMap((w) => (was[w.set.id] ? [[w.set.id, was[w.set.id]] as const] : []));
            // one that is held already stays the very same, so that a wheel that is on is not drawn again
            return { [set.id]: { rear, front }, ...Object.fromEntries(held) };
          });
        } catch {
          failed = true;
        }
      }
      if (live) setMissing(failed);
    })();
    return () => {
      live = false;
    };
  }, [wanted, tries]);
  return { pictures, missing, again: () => setTries((n) => n + 1) };
}
