import type { BikeStudy, WheelFront } from '@fitting-room/core';

/*
 * A study kept on file, for a sample photo: what was worked out about it beforehand, so that it
 * opens ready to try wheels on and nobody waits. tools/photos/samples.ts writes them.
 */

interface SavedFront extends Omit<WheelFront, 'a'> {
  /** The mask as runs: a value, how many pixels hold it, the next value, and so on. */
  runs: number[];
}

export interface SavedStudy extends Omit<BikeStudy, 'front'> {
  /** The working photo's size when it was made: a study fits only a photo of that size. */
  W: number;
  H: number;
  front: { rear: SavedFront; front: SavedFront };
}

function pack({ a, ...rest }: WheelFront): SavedFront {
  const runs: number[] = [];
  for (let i = 0; i < a.length;) {
    let n = i + 1;
    while (n < a.length && a[n] === a[i]) n++;
    runs.push(a[i], n - i);
    i = n;
  }
  return { ...rest, runs };
}

function unpack({ runs, ...rest }: SavedFront): WheelFront {
  const a = new Uint8Array(rest.w * rest.h);
  let at = 0;
  for (let i = 0; i < runs.length; i += 2) {
    a.fill(runs[i], at, at + runs[i + 1]);
    at += runs[i + 1];
  }
  return { ...rest, a };
}

export const packStudy = (study: BikeStudy, W: number, H: number): SavedStudy => ({
  ...study,
  W,
  H,
  front: { rear: pack(study.front.rear), front: pack(study.front.front) },
});

export const unpackStudy = ({ front, bike, measure, facesLeft, sharpened }: SavedStudy): BikeStudy => ({
  bike,
  measure,
  facesLeft,
  sharpened,
  front: { rear: unpack(front.rear), front: unpack(front.front) },
});
