import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { wheelbaseMm } from '@fitting-room/core';
import { Stage } from './components/Stage.tsx';
import { Tape } from './components/Tape.tsx';
import {
  UCI_LIMIT,
  WHEELS,
  changeLabel,
  withDepth,
  type Depths,
  type WheelName,
} from './lib/tape.ts';
import type { TryOn } from './tryon/engine.ts';

/*
 * The app shell (milestone M0): the frame every later milestone fills in. It opens on the sample
 * bike, already in try-on, and one drag of the tape deepens its rims. Wheels is the only tab
 * that is built; the others say when they arrive.
 */

/** Which milestone's build this is. Shown beside the name, so a build on a phone names itself. */
const BUILD = 'build M0';

const TABS = [
  { id: 'wheels', label: 'Wheels', arrives: null },
  { id: 'cockpit', label: 'Cockpit', arrives: 'M3' },
  { id: 'saddle', label: 'Saddle', arrives: 'M3' },
  { id: 'extras', label: 'Extras', arrives: 'M3' },
  { id: 'colour', label: 'Colour', arrives: 'M2' },
] as const;

const WHEEL_LABEL: Record<WheelName, string> = { rear: 'Rear rim', front: 'Front rim' };

/** How deep the sample's rims are shown going on first open, in millimetres. */
const INTRO_DEPTH = 62;

export function App() {
  const [tryOn, setTryOn] = useState<TryOn | null>(null);
  const [depths, setDepths] = useState<Depths>({ rear: 45, front: 45 });
  const [active, setActive] = useState<WheelName>('rear');
  const [linked, setLinked] = useState(true);
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(null);
  const touched = useRef(false);
  const showTimings = useMemo(() => new URLSearchParams(window.location.search).has('perf'), []);

  const onReady = useCallback((t: TryOn) => {
    setTryOn(t);
    setDepths(t.measured);
  }, []);

  // On first open, the sample's rims deepen once, so the page shows what it does.
  useEffect(() => {
    if (!tryOn || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = tryOn.measured.rear;
    let frame = 0;
    let began: number | null = null;
    const step = (now: number) => {
      if (touched.current) return;
      if (began === null) began = now;
      const p = Math.min(1, (now - began) / 1100);
      const eased = 1 - Math.pow(1 - p, 3);
      const mm = p < 1 ? from + (INTRO_DEPTH - from) * eased : INTRO_DEPTH;
      setDepths({ rear: mm, front: mm });
      if (p < 1) frame = requestAnimationFrame(step);
    };
    const wait = window.setTimeout(() => {
      frame = requestAnimationFrame(step);
    }, 650);
    return () => {
      window.clearTimeout(wait);
      cancelAnimationFrame(frame);
    };
  }, [tryOn]);

  // A notice leaves by itself.
  useEffect(() => {
    if (!notice) return;
    const leave = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(leave);
  }, [notice]);

  const say = (text: string) => setNotice({ text, id: Date.now() });

  const setDepth = (mm: number) => {
    touched.current = true;
    setDepths((d) => withDepth(d, active, mm, linked));
  };

  const overLimit = Math.max(Math.round(depths.rear), Math.round(depths.front)) > UCI_LIMIT;

  return (
    <div className="app">
      <header className="bar">
        <div className="brand">
          <h1 className="brand-name">Fitting Room</h1>
          <span className="brand-tag">{BUILD}</span>
        </div>
        <button
          className="btn primary"
          type="button"
          onClick={() =>
            say('Your own photo comes with the next milestone, M1. Until then, try the sample bike.')
          }
        >
          Use my bike
        </button>
      </header>

      <Stage depths={depths} onReady={onReady} showTimings={showTimings} />

      <main className="panel" aria-label="Rim depth">
        <div className="readouts">
          {WHEELS.map((name) => {
            const measured = tryOn ? tryOn.measured[name] : depths[name];
            const change = changeLabel(depths[name], measured);
            return (
              <button
                key={name}
                className="readout"
                type="button"
                aria-pressed={active === name}
                onClick={() => {
                  touched.current = true;
                  setActive(name);
                }}
              >
                <span className="readout-label">{WHEEL_LABEL[name]}</span>
                <span className="readout-value">
                  <b data-testid={`depth-${name}`}>{Math.round(depths[name])}</b>
                  <i>mm</i>
                </span>
                <span className="readout-note">
                  Sample rim is {Math.round(measured)}
                  {change && `, ${change}`}
                </span>
              </button>
            );
          })}
          <label className="together">
            <input
              type="checkbox"
              checked={linked}
              onChange={(e) => {
                touched.current = true;
                setLinked(e.target.checked);
              }}
            />
            <span>Move both</span>
          </label>
        </div>

        <Tape
          value={depths[active]}
          onChange={setDepth}
          label={`${WHEEL_LABEL[active]} depth in millimetres`}
        />

        {overLimit ? (
          <p className="under-tape flag" data-testid="under-tape">
            Deeper than {UCI_LIMIT} mm is over the UCI limit for road races.
          </p>
        ) : (
          <p className="under-tape" data-testid="under-tape">
            {tryOn && (
              <>
                Wheelbase reads{' '}
                <b>{Math.round(wheelbaseMm(tryOn.wheels.rear, tryOn.wheels.front))} mm</b>
              </>
            )}
          </p>
        )}
      </main>

      <nav className="tabs" aria-label="Parts">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className="tab"
            type="button"
            aria-current={tab.arrives ? undefined : 'true'}
            data-soon={tab.arrives ? '' : undefined}
            onClick={() => {
              if (tab.arrives) say(`${tab.label} is not built yet. It arrives with milestone ${tab.arrives}.`);
            }}
          >
            {tab.label}
            {tab.arrives && <span className="visually-hidden">, not built yet</span>}
          </button>
        ))}
      </nav>

      <p className="notice" role="status" hidden={!notice}>
        {notice?.text}
      </p>
    </div>
  );
}
