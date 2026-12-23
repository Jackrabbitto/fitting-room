import type { Facts } from './words.ts';

/*
 * One of the two wheels, under the photo: a letter and no more until one has been picked by eye, then
 * its maker's numbers, one above the other's so they can be read down.
 */

export function SideRow({
  letter,
  facts,
  state,
  showing,
  kept,
  brief = false,
  onShow,
}: {
  letter: string;
  /** Its name and numbers, once they may be known. */
  facts: Facts | null;
  /** What to say of it while they may not. */
  state: string;
  showing: boolean;
  kept: boolean;
  /** Its name, depth and weight on one line, for when there is more to say under it. */
  brief?: boolean;
  onShow?: () => void;
}) {
  return (
    <div
      className="side"
      data-on={showing}
      data-kept={kept}
      data-brief={brief}
      data-testid={`side-${letter}`}
    >
      <button
        type="button"
        className="side-show"
        aria-pressed={showing}
        aria-label={`Show ${letter}${facts ? `, ${facts.maker} ${facts.name}` : ''}`}
        disabled={!onShow}
        onClick={onShow}
      />
      <span className="side-letter" aria-hidden="true">
        {letter}
        {kept && <i className={brief ? 'visually-hidden' : undefined}>Kept</i>}
      </span>
      {facts ? (
        <>
          <span className="side-name">
            {!brief && <small>{facts.maker}</small>}
            {facts.name}
            {!brief && facts.tyres && <small>{facts.tyres}</small>}
          </span>
          <span className="side-numbers">
            {facts.depth && (
              <span>
                <b>{facts.depth}</b> mm
              </span>
            )}
            <span>
              {facts.weight ? (
                <>
                  <b>{facts.weight}</b> g
                </>
              ) : (
                'No weight'
              )}
            </span>
            {!brief && facts.source && (
              <a className="link" href={facts.source} target="_blank" rel="noreferrer noopener">
                Source
              </a>
            )}
          </span>
        </>
      ) : (
        <span className="side-state">{state}</span>
      )}
    </div>
  );
}
