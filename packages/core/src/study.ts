import { greyDirections, spread } from './angled.ts';
import { findFront, rearness, type BikeFront } from './front.ts';
import { flatGround } from './ground.ts';
import { measureBike, type BikeMeasure, type KnownSizes } from './measure.ts';
import { sharpen, type GreyPhoto } from './outline.ts';
import { planeAt, planeOf, type Plane } from './plane.ts';
import type { BikeReading } from './read.ts';
import { lookAt, type Segmenter } from './segment.ts';
import type { Pixels } from './types.ts';

/*
 * A closer look at a photo whose wheels have been found: the wheels' outlines sharpened, and what
 * stands in front of them worked out. This is what a new wheel needs before it can go in.
 */

export interface BikeStudy {
  bike: BikeReading;
  measure: BikeMeasure;
  /** What stands in front of each wheel. */
  front: BikeFront;
  /** Whether the bike points left in the photo: the usual drive-side photo points right. */
  facesLeft: boolean;
  /** Whether each wheel's outline could be sharpened, or the first reading stands. */
  sharpened: { rear: boolean; front: boolean };
}

/**
 * @param known     what is known of the bike's sizes, which steadies the scale
 * @param facesLeft which way the bike points in the photo, if that is known: told from the photo if not
 * @param step      called as the work goes on, with how far along it is, 0 to 1
 */
export async function studyBike<E>(
  px: Pixels,
  W: number,
  H: number,
  grey: GreyPhoto,
  first: BikeReading,
  seg: Segmenter<E>,
  known?: KnownSizes,
  facesLeft?: boolean,
  step?: (share: number) => void,
): Promise<BikeStudy> {
  let bike = first;
  let measure = measureBike(bike, known);
  type Side = 'left' | 'right';
  // From an angle the front wheel may be turned, and its plane is then not the bike's: up in the
  // photo is still up on it.
  const { angled } = measure;
  const planesFor = (rear: Side, front: Side) =>
    [
      planeAt(bike[rear], measure[rear], bike[front], false),
      angled
        ? planeOf(
            { ...bike[front].inner, shape: bike[front].shape },
            measure[front].pxPerMm,
            front === 'right' ? 1 : -1,
          )
        : planeAt(bike[front], measure[front], bike[rear], true),
    ] as const;

  // One look at each wheel serves whichever way the bike points.
  const [asRear, asFront] = planesFor('left', 'right');
  const leftLook = await lookAt(seg, px, W, H, bike.left, asRear);
  step?.(0.25);
  const rightLook = await lookAt(seg, px, W, H, bike.right, asFront);
  step?.(0.5);
  let left = facesLeft;
  if (left === undefined) {
    const usual = await rearness(leftLook);
    // A drive-side photo is the usual one: only a clear answer the other way turns the bike round.
    left = usual < 0.7 && (await rearness(rightLook.over(planesFor('right', 'left')[0]))) > usual + 0.15;
  }
  const side: readonly [Side, Side] = left ? ['right', 'left'] : ['left', 'right'];
  let [rearPlane, frontPlane] = planesFor(...side);
  const rearLook = (left ? rightLook : leftLook).over(rearPlane);
  const frontLook = (left ? leftLook : rightLook).over(frontPlane);
  step?.(0.53);

  // The outlines again, in directions where nothing stands in front of the rim. From an angle that
  // cannot be said beforehand, so places that look like tyre or rim are asked about in turn.
  const clear = (plane: Plane, side: Side): number[][] => {
    const w = bike[side];
    const mm = ((w.inner.r + (w.tyre?.r ?? w.inner.r * 1.3)) / 2 / plane.pxPerMm) | 0;
    const grey = greyDirections(px, W, H, plane, mm, 6);
    return [0, 1, 2, 3].map((t) => spread(grey.slice(t * 2), 9 - 2 * (t % 2)));
  };
  const loose = angled ? { q: 0.4, off: 0.2 } : undefined;
  const rear = await sharpen(
    rearLook,
    grey,
    bike[side[0]],
    angled ? clear(rearPlane, side[0]) : [100, 150, 205, 255, 300],
    loose,
  );
  const front = await sharpen(
    frontLook,
    grey,
    bike[side[1]],
    angled ? clear(frontPlane, side[1]) : [60, 15, -40, -90, -140, 165],
    loose,
  );
  if (rear?.wheel || front?.wheel) {
    bike = {
      ...bike,
      [side[0]]: rear?.wheel ?? bike[side[0]],
      [side[1]]: front?.wheel ?? bike[side[1]],
    };
    measure = measureBike(bike, known);
    [rearPlane, frontPlane] = planesFor(...side);
  }
  step?.(0.6);

  const parts = await findFront(
    px,
    W,
    H,
    bike[side[0]],
    bike[side[1]],
    rearLook.over(rearPlane),
    frontLook.over(frontPlane),
    (share) => step?.(0.6 + 0.4 * share),
    {
      angled,
      rearRing: rear?.mask,
      frontRing: front?.mask,
      cutOut: flatGround(px, W, H) !== null,
    },
  );
  return {
    bike,
    measure,
    facesLeft: left,
    front: parts,
    sharpened: { rear: !!rear?.wheel, front: !!front?.wheel },
  };
}
