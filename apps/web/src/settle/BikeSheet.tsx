import { BIKES } from '@fitting-room/catalogue';
import { dayOf, isOwn, notes, notesOn } from './memory.ts';
import type { TheBike } from '../tryon/useBike.ts';
import { Sheet } from '../ui/controls.tsx';

/*
 * The bikes there are to ask about, what is known of the one that is open, and what this device keeps.
 */

/** A bike in a line: what it is, or that it is the rider's own photo. */
export function calledBy(key: string | null, on: Pick<TheBike, 'samples'>): string {
  const sample = on.samples.find((one) => one.image === key);
  if (sample) return sample.label;
  const known = notesOn(key).known;
  const bike = BIKES.find((one) => one.id === known?.bike);
  if (bike) return `${bike.maker} ${bike.name}`;
  return isOwn(key) ? `Your photo of ${dayOf(key)}` : 'The sample bike';
}

export function BikeSheet({
  on,
  open,
  own,
  onOpen,
  onPhoto,
  onName,
  onWheels,
  onForget,
  onClose,
}: {
  on: TheBike;
  open: boolean;
  /** The wheels on the bike that is open, in words. */
  own: string;
  onOpen: (key: string) => void;
  onPhoto: () => void;
  onName: () => void;
  onWheels: () => void;
  onForget: () => void;
  onClose: () => void;
}) {
  const keys = [...on.samples.map((one) => one.image), ...Object.keys(notes().bikes).filter(isOwn)];
  const { bike, size, ownTyre, known } = on;
  return (
    <Sheet title="Bikes" open={open} onClose={onClose}>
      <ul className="lines">
        {keys.map((key) => (
          <li key={key}>
            <button type="button" className="line" aria-current={key === on.key} onClick={() => onOpen(key)}>
              <span>{calledBy(key, on)}</span>
              <small>{notesOn(key).settled.at(-1)?.said ?? 'Nothing settled yet'}</small>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="main" onClick={onPhoto}>
        Take or choose a photo
      </button>
      <p>
        Best is the drive side with both wheels in the picture. From an angle works too. Your photo stays on
        this device: nothing is sent anywhere.
      </p>

      <h3>{calledBy(on.key, on)}</h3>
      <ul className="lines">
        <li>
          <button type="button" className="line" onClick={onWheels}>
            <span>Wheels on it</span>
            <small>{own}</small>
          </button>
        </li>
        <li>
          <button type="button" className="line" onClick={onName}>
            <span>Bike and tyres</span>
            <small>
              {bike ? `${bike.maker} ${bike.name}${size ? `, size ${size.id}` : ''}` : 'Bike not named'}
              {', '}
              {known.tyreMm
                ? `${known.tyreMm} mm tyres`
                : ownTyre
                  ? `tyres about ${Math.round(ownTyre.mm)} mm`
                  : 'tyres not read'}
            </small>
          </button>
        </li>
        <li>
          <a className="line" href="#bench">
            <span>Try anything on it</span>
            <small>Every wheel, tyre and depth</small>
          </a>
        </li>
      </ul>
      <p>
        Your bikes, photos and answers are kept in this browser, for next time.{' '}
        <button type="button" className="link" onClick={onForget}>
          Forget them all
        </button>
      </p>
      <p>
        Fitting Room is not affiliated with any maker. The wheels are their makers’ own pictures, at their
        published depths.
      </p>
    </Sheet>
  );
}
