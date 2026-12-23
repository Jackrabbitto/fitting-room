import type { RimNumbers, Wheelset } from '@fitting-room/catalogue';
import type { TyreReport } from './tyres.ts';

/*
 * What is published about the wheel that is on, beside what was read of the rider's own. Short: the
 * Tyres tab has the rest.
 */

const grams = (n: number) => n.toLocaleString('en-GB');
/** Front and rear as makers give them, or one number where they are the same. */
export const both = (front: number, rear: number) => (rear === front ? `${rear}` : `${front}/${rear}`);

export function WheelFacts({
  set,
  yours,
  overLimit,
  report,
  onName,
}: {
  set: Wheelset;
  /** The depths read off the photo, or null while it has not been read. */
  yours: { rear: number; front: number } | null;
  overLimit: boolean;
  /** What is to be said of the tyres it is shown on. */
  report: TyreReport;
  /** Asks which bike it is. */
  onName: () => void;
}) {
  /** A width both rims have published, in words, or nothing where the maker leaves it out. */
  const width = (which: keyof RimNumbers & ('externalMm' | 'internalMm'), words: string) => {
    const [rear, front] = [set.rear[which]?.value, set.front[which]?.value];
    return rear && front ? (
      <>
        <b>{both(front, rear)}</b> {words}
      </>
    ) : null;
  };
  const outer = width('externalMm', 'mm wide');
  const inner = width('internalMm', outer ? 'inside' : 'mm inside');
  return (
    <div className="wheel-facts" data-testid="wheel-facts">
      <p>
        <b>{both(set.front.depthMm.value, set.rear.depthMm.value)}</b> mm deep
        {yours && (
          <>
            , yours about <b>{both(yours.front, yours.rear)}</b>
          </>
        )}
        {overLimit && <em> · over the UCI road limit</em>}
      </p>
      <p>
        {outer}
        {outer && inner && ', '}
        {inner}
        {(outer ?? inner) && ' · '}
        {set.weightG && (
          <>
            <b>{grams(set.weightG.value)}</b> g ·{' '}
          </>
        )}
        <a className="link" href={set.rear.depthMm.source} target="_blank" rel="noreferrer noopener">
          Source
        </a>
      </p>
      {(report.shown ?? report.frame ?? report.ask) && (
        <p data-testid="tyres">
          {[report.shown, report.frame].map(
            (said) =>
              said && (
                <span key={said.brief} className={said.flag ? 'flagged' : undefined}>
                  {said.brief}{' '}
                </span>
              ),
          )}
          {report.ask && (
            <button type="button" className="link" onClick={onName}>
              Name your bike
            </button>
          )}
        </p>
      )}
    </div>
  );
}
