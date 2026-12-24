import { Fragment, useEffect, useState } from 'react';
import { BIKES } from '@fitting-room/catalogue';
import { sampleUrl } from '../tryon/photo.ts';
import type { TheBike } from '../tryon/useBike.ts';
import { Sheet } from '../ui/controls.tsx';
import { Camera, Chevron } from './icons.tsx';
import { dayOf, isOwn, keptElsewhere, notes, notesOn, picturesHere } from './memory.ts';
import { called } from './words.ts';

/* The bikes there are to try wheels on: the rider's own, bikes as their makers sell them, and other riders'
   photos. A press on any of them shows that bike. Then what is known of the rider's own, where it is open,
   and what this device keeps. */

type Of = Pick<TheBike, 'samples'>;

const bikeOf = (key: string | null, on: Of) => {
  const id = on.samples.find((one) => one.image === key)?.bike ?? notesOn(key).known?.bike;
  return BIKES.find((one) => one.id === id);
};

/** A bike in a few words: what it is, or that it is the rider's own. */
export function calledBy(key: string | null, on: Of): string {
  const bike = bikeOf(key, on);
  if (bike) return `${bike.maker} ${bike.name}`;
  return isOwn(key) ? 'Your bike' : 'Example bike';
}

/** The same in as few letters as will do: "Crux 5", but not "S5", which is a name only with its maker's. */
export function shortFor(key: string | null, on: Of): string {
  const bike = bikeOf(key, on);
  return bike && bike.name.length > 3 ? bike.name.replace(/^S-Works /, '') : calledBy(key, on);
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

  const card = (key: string, picture: string | undefined, open: () => void, what?: string) => {
    const bike = bikeOf(key, on);
    return (
      <button key={key} type="button" className="tile bike-tile" aria-current={key === on.key} onClick={open}>
        {picture ? <img src={picture} alt="" loading="lazy" decoding="async" /> : <i />}
        {bike && <small>{bike.maker}</small>} <b>{bike?.name ?? calledBy(key, on)}</b>{' '}
        {what && <small>{what}</small>}
      </button>
    );
  };
  /** What a photo cannot say of the rider's own bike. */
  const theirs = (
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
            <b>Which bike it is, and its tyres</b>
            <small>
              {[
                bike ? `${bike.maker} ${bike.name}${size ? `, size ${size.id}` : ''}` : 'Bike not named',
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
    </ul>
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
          {mine.length > 0 && (
            <div className="tiles">
              {mine.map((key) =>
                card(
                  key,
                  here?.get(key),
                  () => (isGone(key) ? onPhoto(key) : onOpen(key)),
                  isGone(key) ? 'Photo no longer here: bring it again' : `Your photo, ${dayOf(key)}`,
                ),
              )}
            </div>
          )}
          {isOwn(on.key) && theirs}
          {[
            { title: 'Or pick a bike to see', all: on.samples.filter(({ studio }) => studio) },
            { title: 'Riders’ own photos', all: on.samples.filter(({ studio }) => !studio) },
          ].map(
            ({ title, all }) =>
              all.length > 0 && (
                <Fragment key={title}>
                  <h3>{title}</h3>
                  <div className="tiles">
                    {all.map((one) =>
                      card(one.image, sampleUrl(one.thumb ?? one.image), () => onOpen(one.image), one.about),
                    )}
                  </div>
                </Fragment>
              ),
          )}
          <h3>More to try</h3>
          <ul className="rows">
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
            Fitting Room is not affiliated with any maker. The wheels, and the bikes to pick from, are their
            makers’ own pictures, the wheels at their published depths.
          </p>
        </>
      )}
    </Sheet>
  );
}
