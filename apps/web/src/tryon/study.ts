import type { BikeStudy, WheelFront } from '@fitting-room/core';

/*
 * A study kept on file, for a sample photo: what was worked out about it beforehand, so that it
 * opens ready to try wheels on and nobody waits. tools/photos/samples.ts writes them.
 */

interface SavedFront extends Omit<WheelFront, 'a' | 'beside'> {
  /** The mask as runs: a value, how many pixels hold it, the next value, and so on. */
  runs: number[];
  /** And the mask of the frame past the tyre: none in a study made before there was one. */
  beside?: number[];
}

export interface SavedStudy extends Omit<BikeStudy, 'front'> {
  /** The working photo's size when it was made: a study fits only a photo of that size. */
  W: number;
  H: number;
  front: { rear: SavedFront; front: SavedFront };
}

function toRuns(mask: Uint8Array): number[] {
  const runs: number[] = [];
  for (let i = 0; i < mask.length;) {
    let n = i + 1;
    while (n < mask.length && mask[n] === mask[i]) n++;
    runs.push(mask[i], n - i);
    i = n;
  }
  return runs;
}

function fromRuns(runs: readonly number[], length: number): Uint8Array {
  const mask = new Uint8Array(length);
  let at = 0;
  for (let i = 0; i < runs.length; i += 2) {
    mask.fill(runs[i], at, at + runs[i + 1]);
    at += runs[i + 1];
  }
  return mask;
}

const pack = ({ a, beside, ...rest }: WheelFront): SavedFront => ({
  ...rest,
  runs: toRuns(a),
  beside: toRuns(beside),
});

const unpack = ({ runs, beside, ...rest }: SavedFront): WheelFront => ({
  ...rest,
  a: fromRuns(runs, rest.w * rest.h),
  beside: fromRuns(beside ?? [], rest.w * rest.h),
});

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
