import type { Wheelset } from '@fitting-room/catalogue';
import { Sheet } from '../ui/controls.tsx';
import { WheelImage } from './WheelImage.tsx';
import { besideNow, called, checksFor, figuresOf, sourcesOf, type OnBike } from './words.ts';

/* What to know of a wheel before buying it: its numbers beside those of the wheels on the bike now, what its
   maker and the bike's publish of tyres, and where all of it was read. */

const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function Details({
  set,
  on,
  cardOf,
  open,
  onWheels,
  onClose,
}: {
  set: Wheelset;
  on: OnBike;
  /** The picture of a wheel, by its id. */
  cardOf: (id: string) => string | undefined;
  open: boolean;
  /** Lets the rider say which wheels are on the bike now. */
  onWheels: () => void;
  onClose: () => void;
}) {
  const isTheirs = set.id === on.own?.id;
  /** A pair at the head of its column: its picture over its name. */
  const pair = (one: Wheelset) => (
    <>
      <WheelImage src={cardOf(one.id)} />
      <small>{one.maker}</small> {one.name}
    </>
  );
  return (
    <Sheet title={isTheirs ? 'On it now' : 'Before you buy'} open={open} onClose={onClose}>
      {open && (
        <>
          {isTheirs ? (
            <>
              <h3>{called(set)}</h3>
              <ul className="checks" data-testid="figures">
                {figuresOf(set, on).map(({ value, what }) => (
                  <li key={what}>
                    {what}: <b>{value ?? 'not known'}</b>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <table className="beside" data-testid="beside">
              <thead>
                <tr>
                  <td />
                  <th scope="col">
                    <span>On it now</span>
                    {on.own ? (
                      pair(on.own)
                    ) : (
                      <button type="button" onClick={onWheels} aria-label="Say which wheels are on it now">
                        <i className="tile-blank">?</i>
                        <span className="inline">Say which</span>
                      </button>
                    )}
                  </th>
                  <th scope="col">
                    <span>Tried on</span>
                    {pair(set)}
                  </th>
                </tr>
              </thead>
              <tbody>
                {besideNow(set, on).map((row) => (
                  <tr key={row.what}>
                    <th scope="row">{row.what}</th>
                    <td>{row.now}</td>
                    <td>{row.new}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!isTheirs && (
            <>
              <h3>To check</h3>
              <ul className="checks" data-testid="checks">
                {checksFor(set, on).map(({ text, flag }) => (
                  <li key={text} data-flag={flag}>
                    {text}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3>Where the numbers are from</h3>
          <ul className="pages">
            {sourcesOf(set, isTheirs ? on.build : undefined).map(({ href, site, readOn, provisional }) => (
              <li key={href}>
                <a href={href} target="_blank" rel="noreferrer noopener">
                  {site}
                </a>
                <span>
                  read on {day(readOn)}
                  {provisional && ', as a search engine quotes it: to be read again'}
                </span>
              </li>
            ))}
          </ul>
          <p>
            Fitting Room is not affiliated with any maker. The wheels are their makers’ own pictures, at their
            published depths.
          </p>
        </>
      )}
    </Sheet>
  );
}
