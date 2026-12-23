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
          // only what is wanted is held: each pair is some fifty megabytes
          setPictures((was) => ({
            ...Object.fromEntries(wanted.flatMap((w) => (was[w.set.id] ? [[w.set.id, was[w.set.id]]] : []))),
            [set.id]: { rear, front },
          }));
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
