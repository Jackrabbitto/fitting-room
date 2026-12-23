import type { Facts } from './words.ts';

/*
 * One of the two wheels, under the photo: a letter and no more until one has been picked by eye, then
 * its maker's numbers, one above the other's so they can be read down.
 */

export function SideRow({
  letter,
  facts,
  state,
  picture,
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
  /** Its maker's picture, for as long as it is not on the bike. */
  picture?: string;
  showing: boolean;
  kept: boolean;
  /** On two lines and without its tyres, for when there is more to say under it. */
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
        aria-label={`Show ${letter}${facts ? `, ${facts.full}` : ''}`}
        disabled={!onShow}
        onClick={onShow}
      />
      <span className="side-letter" aria-hidden="true">
        {letter}
        {kept && <i>Kept</i>}
      </span>
      {facts ? (
        <>
          <span className="side-name">
            <small>{facts.maker}</small>
            {facts.name}
            {!brief && facts.tyres && <small>{facts.tyres}</small>}
          </span>
          <span className="side-numbers">
            {facts.depth && (
              <span>
                <b>{facts.depth}</b> mm
              </span>
            )}
            {facts.weight ? (
              <span>
                <b>{facts.weight}</b> g
              </span>
            ) : (
              facts.source && <span>No weight given</span>
            )}
            {facts.source && (
              <a className="link" href={facts.source} target="_blank" rel="noreferrer noopener">
                Source
              </a>
            )}
          </span>
        </>
      ) : (
        <>
          <span className="side-state">{state}</span>
          {picture && <img src={picture} alt="" decoding="async" />}
        </>
      )}
    </div>
  );
}
