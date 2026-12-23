import { useEffect, useState } from 'react';
import { BIKES } from '@fitting-room/catalogue';
import { sampleUrl } from '../tryon/photo.ts';
import type { TheBike } from '../tryon/useBike.ts';
import { Sheet } from '../ui/controls.tsx';
import { Camera, Chevron } from './icons.tsx';
import { dayOf, isOwn, keptElsewhere, notes, notesOn, picturesHere } from './memory.ts';
import { called } from './words.ts';

/* The bikes there are to try wheels on, what is known of the one that is open, and what this device keeps. */

/** A bike in a few words: what it is, or that it is the rider's own photo. */
export function calledBy(key: string | null, on: Pick<TheBike, 'samples'>): string {
  const id = on.samples.find((one) => one.image === key)?.bike ?? notesOn(key).known?.bike;
  const bike = BIKES.find((one) => one.id === id);
  if (bike) return `${bike.maker} ${bike.name}`;
  return isOwn(key) ? 'Your bike' : 'Example bike';
}

export function BikeSheet({
  on,
  open,
  onOpen,
  onPhoto,
  onName,
  onWheels,
  onForget,
  onClose,
}: {
  on: TheBike;
  open: boolean;
  onOpen: (key: string) => void;
  /** Lets the rider choose a photo: of a new bike, or again of one whose photo is no longer here. */
  onPhoto: (again?: string) => void;
  onName: () => void;
  onWheels: () => void;
  onForget: () => void;
  onClose: () => void;
}) {
  /** The rider's own photos that are still on this device, each at an address in this page. */
  const [here, setHere] = useState<ReadonlyMap<string, string> | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    let shown: ReadonlyMap<string, string> = new Map();
    void picturesHere().then((all) => {
      shown = new Map([...all].map(([key, picture]) => [key, URL.createObjectURL(picture)]));
      if (live) setHere(shown);
      else for (const url of shown.values()) URL.revokeObjectURL(url);
    });
    return () => {
      live = false;
      setHere(null);
      for (const url of shown.values()) URL.revokeObjectURL(url);
    };
  }, [open]);

  const mine = Object.keys(notes().bikes).filter(isOwn).reverse();
  const { bike, size, ownTyre, known, choices } = on;
  const wheels = choices.find(({ set }) => set.id === known.wheels)?.set;
  /** One of the rider's own whose photo has gone: what was tried on it is still known. */
  const isGone = (key: string) => key !== on.key && here !== null && !here.has(key);

  const card = (key: string, picture: string | undefined, what: string, open: () => void) => (
    <button key={key} type="button" className="bike-tile" aria-current={key === on.key} onClick={open}>
      {picture ? <img src={picture} alt="" loading="lazy" decoding="async" /> : <i />}
      <b>{calledBy(key, on)}</b>
      <small>{what}</small>
    </button>
  );
  return (
    <Sheet title="Bikes" open={open} onClose={onClose}>
      {open && (
        <>
          <button type="button" className="go" onClick={() => onPhoto()}>
            <Camera />
            Use a photo of my bike
          </button>
          <p>From the side, with both wheels in the picture. It stays on this device: nothing is sent.</p>
          <div className="bike-tiles">
            {mine.map((key) =>
              card(
                key,
                here?.get(key),
                isGone(key) ? 'Photo no longer here: bring it again' : `Your photo, ${dayOf(key)}`,
                () => (isGone(key) ? onPhoto(key) : onOpen(key)),
              ),
            )}
            {on.samples.map((one) =>
              card(one.image, sampleUrl(one.thumb ?? one.image), 'Example', () => onOpen(one.image)),
            )}
          </div>

          <h3>{isOwn(on.key) ? 'Your bike' : 'The bike in this photo'}</h3>
          <ul className="rows">
            <li>
              <button type="button" onClick={onWheels}>
                <span>
                  <b>Wheels on it now</b>
                  <small>{wheels ? called(wheels) : 'Say which, to compare weight and depth'}</small>
                </span>
                <Chevron />
              </button>
            </li>
            <li>
              <button type="button" onClick={onName}>
                <span>
                  <b>Bike and tyres</b>
                  <small>
                    {[
                      bike
                        ? `${bike.maker} ${bike.name}${size ? `, size ${size.id}` : ''}`
                        : 'Bike not named',
                      known.tyreMm
                        ? `${known.tyreMm} mm tyres`
                        : ownTyre && `tyres about ${Math.round(ownTyre.mm)} mm`,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </span>
                <Chevron />
              </button>
            </li>
            <li>
              <a href="#bench">
                <span>
                  <b>Other tyres and depths</b>
                  <small>Try any size on this bike</small>
                </span>
                <Chevron />
              </a>
            </li>
          </ul>
          <p>
            {keptElsewhere()
              ? 'Your photos are kept in this browser only. Which wheels you tried is kept with this page.'
              : 'Your photos and the wheels you tried are kept in this browser, for next time.'}{' '}
            <button type="button" className="inline" onClick={onForget}>
              Forget them all
            </button>
          </p>
          <p>
            Fitting Room is not affiliated with any maker. The wheels are their makers’ own pictures, at their
            published depths.
          </p>
        </>
      )}
    </Sheet>
  );
}
