import { useEffect, useRef } from 'react';
import type { Wheelset } from '@fitting-room/catalogue';
import { YOURS } from './own.ts';
import type { WheelChoice } from './pictures.ts';

/*
 * The wheels to try on, as pictures: the maker's own wheel on each card, so the choice is made by
 * looks. The first card is the rider's own. A wheel that will not take the tyres on the bike says
 * which it does.
 */

export function WheelStrip({
  choices,
  value,
  tagOf,
  onChange,
}: {
  choices: readonly WheelChoice[];
  value: string;
  /** What a wheel's card says of tyres, and whether that is over the frame's widest. */
  tagOf: (set: Wheelset) => { text: string; flag: boolean } | null;
  onChange: (id: string) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  // keep the wheel that is on in sight, without moving the page
  useEffect(() => {
    const el = strip.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !on) return;
    const left = on.offsetLeft - el.offsetLeft;
    const pad = 32;
    if (left < el.scrollLeft + pad) el.scrollLeft = left - pad;
    else if (left + on.offsetWidth > el.scrollLeft + el.clientWidth - pad)
      el.scrollLeft = left + on.offsetWidth - el.clientWidth + pad;
  }, [value, choices]);
  return (
    <div className="wheel-strip" role="group" aria-label="Wheels" ref={strip}>
      <button
        type="button"
        className="wheel-card"
        aria-pressed={value === YOURS}
        aria-label="Your own wheels"
        onClick={() => onChange(YOURS)}
      >
        <span className="wheel-pic own" aria-hidden="true">
          Yours
        </span>
        <small>As</small>
        <span>Photographed</span>
      </button>
      {choices.map(({ set, card }) => {
        const tag = tagOf(set);
        return (
          <button
            key={set.id}
            type="button"
            className="wheel-card"
            aria-pressed={set.id === value}
            aria-label={`${set.maker} ${set.name}`}
            aria-description={tag ? `Takes ${tag.text}` : undefined}
            onClick={() => onChange(set.id)}
          >
            <img
              className="wheel-pic"
              src={card}
              alt=""
              loading="lazy"
              decoding="async"
              width={76}
              height={76}
            />
            {tag && (
              <i className={tag.flag ? 'wheel-tag flag' : 'wheel-tag'} aria-hidden="true">
                {tag.text}
              </i>
            )}
            <small>{set.maker}</small>
            <span>{set.name}</span>
          </button>
        );
      })}
    </div>
  );
}
