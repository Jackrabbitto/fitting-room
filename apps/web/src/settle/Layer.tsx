import { useEffect, useMemo } from 'react';
import type { Wheelset } from '@fitting-room/catalogue';
import { fittedOn, retyredFor, type Bare, type Pictures } from '../tryon/fit.ts';
import { PhotoView } from '../tryon/PhotoView.tsx';
import type { WorkingPhoto } from '../tryon/photo.ts';
import { AS_IT_IS, type OwnTyre } from '../tryon/tyres.ts';

/*
 * One maker's wheels on the bike, laid over the rider's own photo and drawn before they are asked for:
 * going from one to the other is then only a matter of which is in view, so the eye keeps its place.
 */

export const NONE: readonly never[] = [];
export const nothing = () => undefined;

export function Layer({
  id,
  side,
  set,
  pictures,
  bare,
  photo,
  ownTyre,
  frame,
  showing,
  onDrawn,
}: {
  id: string;
  side: string;
  set: Wheelset;
  pictures: Pictures;
  bare: Bare;
  photo: WorkingPhoto;
  ownTyre: OwnTyre | null;
  frame: { x: number; y: number; w: number; h: number } | null;
  showing: boolean;
  /** Told once the wheel is on, and again when it is taken off. */
  onDrawn: (id: string, on: boolean) => void;
}) {
  const fitted = useMemo(() => fittedOn(set, pictures, bare), [set, pictures, bare]);
  // a wheel that will not take the tyres on the bike is shown on the nearest size its maker gives
  const tyres = useMemo(
    () => (ownTyre ? retyredFor(set, ownTyre, AS_IT_IS, bare) : null),
    [set, ownTyre, bare],
  );
  // Drawing holds the page up, so whatever waits for it to be done is told a moment after it was begun.
  useEffect(() => {
    const done = window.setTimeout(() => onDrawn(id, true), 60);
    return () => {
      window.clearTimeout(done);
      onDrawn(id, false);
    };
  }, [id, onDrawn]);
  return (
    <div className="layer" data-side={side} data-on={showing}>
      <PhotoView
        photo={photo}
        fitted={fitted}
        wheels={NONE}
        fronts={null}
        inner={NONE}
        tyres={tyres}
        original={false}
        rings={null}
        frame={frame}
        taps={NONE}
        onHold={nothing}
        label={`${photo.label}, with other wheels on it.`}
      />
    </div>
  );
}
