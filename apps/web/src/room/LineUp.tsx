import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Chevron } from './icons.tsx';
import { isStill, moves } from './motion.ts';
import { ASIDE, besideFor, stepFor, turnOf } from './row.ts';
import type { Standing } from './useRow.ts';
import { WheelImage } from './WheelImage.tsx';

/*
 * The wheels to choose from, standing in a row on the floor in front of the bike. They roll, and only
 * sideways: each turns by as much as it has moved, and grows as it comes to the middle. The one there is the
 * one on the bike, whether it was tapped, swiped to or picked from the list of all of them, and the ones the
 * bike came on are among them.
 */

/** How many wheels to either side of the middle have their picture, and roll. */
const NEAR = 4;
/** From further away than this many wheels the row does not roll all the way: it is set down so near. */
const FAR = 5;
/** The row has come to rest when it has not moved for so long. */
const REST_MS = 110;
/** Slower than this, in pixels a millisecond, the wheel nearest the middle is where the row will stop. */
const SLOW = 0.45;

interface Props {
  row: readonly Standing[];
  /** The one in the middle. */
  picked: string | undefined;
  /** The ones the bike came on, and the ones that are tried on it: from either the row goes to the other. */
  own: string | undefined;
  other: string | undefined;
  /** How large a wheel is, and how wide the row. */
  size: number;
  W: number;
  /** How often the rider has asked for a picture again that did not come. */
  retries: number;
  onPick: (id: string) => void;
}

/**
 * Rolls the row to a place in it, or the last few steps of the way to one that is far off, and says whether
 * it was not there already.
 */
function rollTo(el: HTMLElement, to: number, step: number): boolean {
  const off = (to - el.scrollLeft) / step;
  if (isStill()) el.scrollTo({ left: to, behavior: 'instant' });
  else {
    // the wheels stand where they stood before it: only which they are has changed
    if (Math.abs(off) > FAR) el.scrollTo({ left: to - Math.sign(off) * NEAR * step, behavior: 'instant' });
    el.scrollTo({ left: to, behavior: 'smooth' });
  }
  return Math.abs(off * step) > 1;
}

export const LineUp = memo(function LineUp({ row, picked, own, other, size, W, retries, onPick }: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const step = stepFor(size, W);
  /** How many are seen to either side, where there are arrows at the ends. */
  const beside = besideFor(size, W);
  const placeOf = (id: string | undefined) => row.findIndex((one) => one.id === id);
  const at = Math.max(0, placeOf(picked));
  /** Where it goes at one press: the pictures there are ready before it does. */
  const next = placeOf(picked === own ? other : own);
  const [near, setNear] = useState(at);
  /** The wheel the row stands at or is on its way to, however it was picked. */
  const there = useRef<string | undefined>(undefined);
  /** Whether it is going there by itself, so that the wheels it passes are not picked on the way. */
  const going = useRef(false);
  const state = useRef({ row, picked, step, size, beside, x: 0, t: 0, frame: 0, rest: 0 });
  useLayoutEffect(() => {
    Object.assign(state.current, { row, picked, step, size, beside });
  });

  const roll = () => {
    const el = rail.current;
    if (!el) return;
    const { step, size, beside } = state.current;
    for (const wheel of el.querySelectorAll<HTMLElement>('[data-i]')) {
      const off = Number(wheel.dataset.i) * step - el.scrollLeft;
      const side = Math.max(-1, Math.min(1, off / step));
      wheel.style.setProperty('--turn', `${turnOf(off, ASIDE * size).toFixed(3)}rad`);
      wheel.style.setProperty('--side', side.toFixed(3));
      wheel.style.setProperty('--aside', Math.abs(side).toFixed(3));
      // one that goes past an arrow is gone by the time it is behind it
      wheel.style.opacity = String(Math.max(0, Math.min(1, 1 + beside - Math.abs(off / step))));
    }
  };

  // the row stands with the picked wheel in the middle whenever it is laid out anew, and rolls to it if not
  const laid = useRef('');
  useLayoutEffect(() => {
    const el = rail.current;
    if (!el || !W) return;
    const lay = `${row.map(({ id }) => id).join()}/${step}/${W}`;
    if (laid.current !== lay || isStill()) {
      laid.current = lay;
      going.current = Math.abs(el.scrollLeft - at * step) > 1;
      el.scrollTo({ left: at * step, behavior: 'instant' });
      setNear(at);
      roll();
    } else if (there.current !== picked) going.current = rollTo(el, at * step, step);
    there.current = picked;
  }, [row, at, step, W, picked]);
  // wheels that come near later are turned to where they belong before they are seen
  useLayoutEffect(roll, [near, row]);

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const s = state.current;
    const pick = (i: number) => {
      const next = s.row[i]?.id;
      if (!next || next === s.picked) return;
      there.current = next;
      onPick(next);
    };
    const nearest = () => Math.min(s.row.length - 1, Math.max(0, Math.round(el.scrollLeft / s.step)));
    const moved = () => {
      moves(REST_MS + 60);
      window.clearTimeout(s.rest);
      s.rest = window.setTimeout(() => {
        going.current = false;
        pick(nearest());
      }, REST_MS);
      if (s.frame) return;
      s.frame = requestAnimationFrame((t) => {
        s.frame = 0;
        const speed = Math.abs(el.scrollLeft - s.x) / Math.max(1, t - s.t);
        [s.x, s.t] = [el.scrollLeft, t];
        roll();
        const i = nearest();
        setNear(i);
        if (!going.current && speed < SLOW && Math.abs(el.scrollLeft / s.step - i) < 0.3) pick(i);
      });
    };
    /** A finger on the row takes it over. */
    const taken = () => {
      going.current = false;
    };
    el.addEventListener('scroll', moved, { passive: true });
    el.addEventListener('touchstart', taken, { passive: true });
    el.addEventListener('wheel', taken, { passive: true });
    return () => {
      el.removeEventListener('scroll', moved);
      el.removeEventListener('touchstart', taken);
      el.removeEventListener('wheel', taken);
      window.clearTimeout(s.rest);
      cancelAnimationFrame(s.frame);
      s.frame = 0;
    };
  }, [onPick]);

  const choose = (i: number, focus = false) => {
    const el = rail.current;
    const to = row[i];
    if (!el || !to) return;
    there.current = to.id;
    moves(600);
    going.current = rollTo(el, i * step, step);
    if (focus) el.querySelector<HTMLElement>(`[data-i="${i}"]`)?.focus({ preventScroll: true });
    onPick(to.id);
  };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: row.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    choose(Math.min(row.length - 1, Math.max(0, to)), true);
  };

  return (
    <div
      className="lineup"
      style={{
        ['--size' as string]: `${size}px`,
        ['--step' as string]: `${step}px`,
        ['--least' as string]: ASIDE,
      }}
    >
      <div
        ref={rail}
        className="lineup-rail"
        role="radiogroup"
        aria-label="Wheels to try, shallow to deep"
        data-testid="row"
        style={{ paddingInline: (W - step) / 2 }}
        onKeyDown={keys}
      >
        {row.map(({ id, name, card }, i) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={i === at}
            aria-label={`${name}${id === own ? ', on the bike now' : ''}`}
            tabIndex={i === at ? 0 : -1}
            className="wheel"
            data-i={i}
            data-wheel={id}
            data-own={id === own || undefined}
            onClick={() => choose(i)}
          >
            <span className="wheel-body">
              {(Math.abs(i - near) <= NEAR || (next >= 0 && Math.abs(i - next) <= NEAR)) && (
                <>
                  <i className="wheel-shadow" />
                  <span className="wheel-face">
                    <WheelImage key={`${retries}/${card}`} src={card} />
                  </span>
                </>
              )}
              {id === own && <span className="wheel-own">On it now</span>}
            </span>
          </button>
        ))}
      </div>
      {beside < Infinity && (
        <>
          <button
            type="button"
            className="lineup-step"
            aria-label="The wheel before"
            disabled={at === 0}
            onClick={() => choose(at - 1)}
          >
            <Chevron />
          </button>
          <button
            type="button"
            className="lineup-step"
            aria-label="The next wheel"
            disabled={at === row.length - 1}
            onClick={() => choose(at + 1)}
          >
            <Chevron />
          </button>
        </>
      )}
    </div>
  );
});
