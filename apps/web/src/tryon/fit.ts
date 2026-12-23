import type { Wheelset } from '@fitting-room/catalogue';
import { innerRadius, tyreStandsMm, type BikeMeasure, type ReadyPicture } from '@fitting-room/core';
import type { Fitted, Retyred } from './PhotoView.tsx';
import { shownOn, type OwnTyre, type TyreChoice } from './tyres.ts';
import type { ReadyWheels } from './work.ts';

/* A wheel and its tyres, as the photo view needs them to draw them on the bike in the photo. */

/** The bike with its old wheels out, measured, and which way it faces. */
export interface Bare {
  layers: ReadyWheels;
  measure: BikeMeasure;
  facesLeft: boolean;
}

/** A maker's own pictures of a pair of wheels. */
export interface Pictures {
  rear: ReadyPicture;
  front: ReadyPicture;
}

const NAMES = ['rear', 'front'] as const;

/** Which wheel in the photo is the rear: the left one in the usual drive-side photo. */
export const sideOf = (name: 'rear' | 'front', facesLeft: boolean): 'left' | 'right' =>
  (name === 'rear') !== facesLeft ? 'left' : 'right';

/** A maker's wheels, each at its published depth. */
export const fittedOn = (set: Wheelset, pictures: Pictures, { layers, measure, facesLeft }: Bare): Fitted[] =>
  NAMES.map((name) => ({
    layer: layers[name].swap,
    picture: pictures[name],
    inner: innerRadius(measure[sideOf(name, facesLeft)], set[name].depthMm.value),
  }));

/** The tyres to draw with a wheel, or with the rider's own wheels, or null for the photo's as they are. */
export function retyredFor(
  set: Wheelset | null,
  own: OwnTyre,
  choice: TyreChoice,
  { layers, measure, facesLeft }: Bare,
): Retyred[] | null {
  const { mm, tread } = shownOn(set, own, choice);
  if (mm === null && tread === 'own' && choice.wall === 'own') return null;
  return NAMES.flatMap((name) => {
    const layer = layers[name].tyre;
    if (!layer) return [];
    const now = measure[sideOf(name, facesLeft)].tyreStandsMm;
    const more = mm === null || now === null ? 0 : tyreStandsMm(mm) - now;
    const tall = layer.tall + more * layer.pxPerMm;
    return [{ layer, look: { tall, tread, wall: choice.wall, ownRim: !set } }];
  });
}
