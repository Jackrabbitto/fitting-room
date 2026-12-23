import type { Wheelset } from '@fitting-room/catalogue';
import { Sheet } from '../ui/controls.tsx';
import { besideNow, called, checksFor, sourcesOf, type OnBike } from './words.ts';

/* What to know of a wheel before buying it: its numbers beside those of the wheels on the bike now, what its
   maker and the bike's publish of tyres, and where all of it was read. */

const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function Details({
  set,
  on,
  open,
  onWheels,
  onClose,
}: {
  set: Wheelset;
  on: OnBike;
  open: boolean;
  /** Lets the rider say which wheels are on the bike now. */
  onWheels: () => void;
  onClose: () => void;
}) {
  const isTheirs = set.id === on.own?.id;
  return (
    <Sheet title="Before you buy" open={open} onClose={onClose}>
      {open && (
        <>
          {isTheirs ? (
            <h3>{called(set)}</h3>
          ) : (
            <>
              <table className="beside" data-testid="beside">
                <thead>
                  <tr>
                    <td />
                    <th scope="col">
                      <small>On it now</small>
                      {on.own ? called(on.own) : 'Not named'}
                    </th>
                    <th scope="col">
                      <small>Tried on</small>
                      {called(set)}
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
              {!on.own && (
                <button type="button" className="inline" onClick={onWheels}>
                  Say which wheels are on it now
                </button>
              )}
            </>
          )}
          <h3 hidden={isTheirs}>To check</h3>
          <ul className="checks" data-testid="checks">
            {checksFor(set, on).map(({ text, flag }) => (
              <li key={text} data-flag={flag}>
                {text}
              </li>
            ))}
          </ul>
          <h3>Where the numbers are from</h3>
          <ul className="pages">
            {sourcesOf(set).map(({ href, site, readOn, provisional }) => (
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
