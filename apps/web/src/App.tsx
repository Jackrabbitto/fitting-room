import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FINISHES, SADDLES, TAPES } from './showroom/materials.ts';
import { barChange, bottleReport, overUciLimit, postShowing, wheelbase } from './showroom/readouts.ts';
import {
  BAR_WIDTH_MAX,
  BAR_WIDTH_MIN,
  BAR_WIDTH_STEP,
  DEPTH_MAX,
  DEPTH_MIN,
  ONE_PIECE_ANGLE,
  SIZES,
  SPACER_MAX,
  SPACER_STEP,
  STEM_ANGLES,
  STEM_MAX,
  STEM_MIN,
  STEM_STEP,
  TYRE_WIDTHS,
  UCI_LIMIT,
  saddleRange,
  sizeOf,
  startingSpec,
  withRimDepth,
  withSize,
  type BikeSpec,
  type WheelName,
} from './showroom/spec.ts';
import type { Backdrop, Insets, ViewId } from './showroom/stage.ts';
import { Readout, Row, Segmented, Swatches } from './ui/controls.tsx';
import { Ruler } from './ui/Ruler.tsx';
import { ShowroomCanvas } from './ui/ShowroomCanvas.tsx';

/*
 * The showroom: one bike on a polished floor, and a tray of parts under the thumb. Six tabs: the
 * bike itself, then the brief's five: Wheels, Cockpit, Saddle, Extras, Colour. Each holds at most
 * one ruler and a few rows of options, and every change shows at once, in millimetres.
 */

const TABS = [
  { id: 'bike', label: 'Bike', view: 'side' },
  { id: 'wheels', label: 'Wheels', view: 'side' },
  { id: 'cockpit', label: 'Cockpit', view: 'cockpit' },
  { id: 'saddle', label: 'Saddle', view: 'saddle' },
  { id: 'extras', label: 'Extras', view: 'frame' },
  { id: 'colour', label: 'Colour', view: 'quarter' },
] as const satisfies readonly { id: string; label: string; view: ViewId }[];
type TabId = (typeof TABS)[number]['id'];

const VIEWS: readonly { id: ViewId; label: string }[] = [
  { id: 'side', label: 'Side' },
  { id: 'quarter', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
];

type CockpitPart = 'spacers' | 'stem' | 'width';

const WHEEL_LABEL: Record<WheelName, string> = { rear: 'Rear rim', front: 'Front rim' };
const signed = (n: number) => (n === 0 ? '' : (n > 0 ? '+' : '\u2212') + Math.abs(n));
const degrees = (deg: number) => `${deg > 0 ? '+' : '\u2212'}${Math.abs(deg)}°`;

export function App() {
  const [spec, setSpec] = useState<BikeSpec>(() => startingSpec());
  const [tab, setTab] = useState<TabId>('wheels');
  const [wheel, setWheel] = useState<WheelName>('rear');
  const [both, setBoth] = useState(true);
  const [cockpitPart, setCockpitPart] = useState<CockpitPart>('spacers');
  const [backdrop, setBackdrop] = useState<Backdrop>('showroom');
  const [look, setLook] = useState<{ view: ViewId; nonce: number }>({ view: 'quarter', nonce: 0 });
  const [insets, setInsets] = useState<Insets>({ top: 56, right: 0, bottom: 260, left: 0 });
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [frameMs, setFrameMs] = useState<number | null>(null);
  const touched = useRef(false);
  const top = useRef<HTMLElement>(null);
  const tray = useRef<HTMLElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const showTimings = useMemo(() => new URLSearchParams(window.location.search).has('perf'), []);
  const start = useMemo(() => startingSpec(spec.size), [spec.size]);
  const size = sizeOf(spec);

  // Tell the showroom which part of the screen the header and the tray leave free.
  useLayoutEffect(() => {
    const measure = () => {
      const header = top.current?.getBoundingClientRect();
      const panel = tray.current?.getBoundingClientRect();
      if (!header || !panel) return;
      const beside = panel.top < window.innerHeight * 0.4; // the tray stands beside the bike, not under it
      const notes = hud.current?.getBoundingClientRect();
      setInsets({
        // with the tray under the bike, the notes sit over it too: keep the saddle clear of both
        top: beside || !notes ? header.bottom : Math.max(header.bottom, notes.bottom),
        left: 0,
        right: beside ? window.innerWidth - panel.left : 0,
        bottom: beside ? 0 : window.innerHeight - panel.top,
      });
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (top.current) watch.observe(top.current);
    if (tray.current) watch.observe(tray.current);
    if (hud.current) watch.observe(hud.current);
    window.addEventListener('resize', measure);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // On first open the bike is shown from the front quarter, then turned side on: the view the
  // wheels are judged from. A visitor who has already taken over is left alone.
  useEffect(() => {
    const turn = window.setTimeout(() => {
      if (!touched.current) setLook((l) => ({ view: 'side', nonce: l.nonce + 1 }));
    }, 1400);
    return () => window.clearTimeout(turn);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const leave = window.setTimeout(() => setNotice(null), 4600);
    return () => window.clearTimeout(leave);
  }, [notice]);

  const say = (text: string) => setNotice({ text, id: Date.now() });
  const change = (next: (s: BikeSpec) => BikeSpec) => {
    touched.current = true;
    setSpec(next);
  };
  const lookFrom = (view: ViewId) => {
    touched.current = true;
    setLook((l) => ({ view, nonce: l.nonce + 1 }));
  };
  const openTab = (id: TabId) => {
    setTab(id);
    // bar width only shows from the front
    lookFrom(id === 'cockpit' && cockpitPart === 'width' ? 'bars' : TABS.find((t) => t.id === id)!.view);
  };
  const pickCockpitPart = (part: CockpitPart) => {
    setCockpitPart(part);
    lookFrom(part === 'width' ? 'bars' : 'cockpit');
  };

  const bar = barChange(spec);
  const bottles = bottleReport(spec);
  const range = saddleRange(size);
  const over = overUciLimit(spec);
  const onePiece = spec.cockpit === 'one-piece';
  const k = size.geometry;

  return (
    <div className="app" data-backdrop={backdrop}>
      <ShowroomCanvas
        spec={spec}
        view={look.view}
        viewNonce={look.nonce}
        insets={insets}
        backdrop={backdrop}
        label={`A road bike in three dimensions, frame size ${size.label}. Rear rim ${spec.rimDepthMm.rear} millimetres deep, front rim ${spec.rimDepthMm.front}.`}
        onFrame={showTimings ? setFrameMs : undefined}
        onFail={setFailed}
      />

      <header className="top" ref={top}>
        <div className="mark">
          <h1>Fitting Room</h1>
          <span>3D preview</span>
        </div>
        <button
          className="pill"
          type="button"
          onClick={() =>
            say('Measuring your own bike from a photo comes next. Until then this is a sample frame.')
          }
        >
          Use my bike
        </button>
      </header>

      <div className="hud" ref={hud}>
        <p className="hud-note">
          Sample frame <b data-testid="size">{size.label}</b> · wheelbase{' '}
          <b data-testid="wheelbase">{wheelbase(spec)}</b> mm
        </p>
        {showTimings && frameMs !== null && (
          <p className="hud-note" data-testid="timings">
            frame {frameMs.toFixed(1)} ms
          </p>
        )}
        <div className="views" role="group" aria-label="View">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              className="pill small"
              aria-pressed={look.view === v.id}
              onClick={() => lookFrom(v.id)}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <section className="tray" ref={tray} aria-label="Parts">
        <div className="panel" data-tab={tab}>
          {tab === 'bike' && (
            <>
              <Row label="Size">
                <Segmented
                  label="Frame size"
                  options={SIZES.map((s) => s.id)}
                  value={spec.size}
                  onChange={(id) => change((s) => withSize(s, id))}
                />
              </Row>
              <div className="readouts compact">
                <Readout label="Stack" value={k.stackMm} unit="mm" testId="stack" />
                <Readout label="Reach" value={k.reachMm} unit="mm" testId="reach" />
                <Readout label="Wheelbase" value={wheelbase(spec)} unit="mm" />
              </div>
              <p className="fine">
                A sample geometry with ordinary proportions, not any maker’s chart. Real bikes join with a
                source for every number.
              </p>
            </>
          )}

          {tab === 'wheels' && (
            <>
              <div className="readouts">
                {(['rear', 'front'] as const).map((name) => {
                  const diff = spec.rimDepthMm[name] - start.rimDepthMm[name];
                  return (
                    <Readout
                      key={name}
                      label={WHEEL_LABEL[name]}
                      value={spec.rimDepthMm[name]}
                      unit="mm"
                      testId={`depth-${name}`}
                      pressed={wheel === name}
                      onPress={() => setWheel(name)}
                      note={
                        spec.rimDepthMm[name] > UCI_LIMIT ? (
                          <em>Over UCI road limit</em>
                        ) : diff ? (
                          `${signed(diff)} from ${start.rimDepthMm[name]}`
                        ) : (
                          'as fitted'
                        )
                      }
                    />
                  );
                })}
                <label className="check">
                  <input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} />
                  <span>Both</span>
                </label>
              </div>
              <Ruler
                label={`${WHEEL_LABEL[wheel]} depth`}
                min={DEPTH_MIN}
                max={DEPTH_MAX}
                step={1}
                tickEvery={5}
                numberEvery={10}
                value={spec.rimDepthMm[wheel]}
                onChange={(mm) => change((s) => withRimDepth(s, wheel, mm, both))}
                mark={{ value: UCI_LIMIT, label: 'UCI' }}
              />
              <Row label="Tyre">
                <Segmented
                  label="Tyre width"
                  options={TYRE_WIDTHS}
                  value={spec.tyreWidthMm}
                  onChange={(mm) => change((s) => ({ ...s, tyreWidthMm: mm }))}
                />
                <Segmented
                  label="Sidewall"
                  options={['black', 'tan'] as const}
                  value={spec.sidewall}
                  onChange={(sidewall) => change((s) => ({ ...s, sidewall }))}
                />
              </Row>
            </>
          )}

          {tab === 'cockpit' && (
            <>
              <div className="readouts compact">
                <Readout
                  label="Spacers"
                  value={spec.spacersMm}
                  unit="mm"
                  testId="spacers"
                  pressed={cockpitPart === 'spacers'}
                  onPress={() => pickCockpitPart('spacers')}
                />
                <Readout
                  label="Stem"
                  value={spec.stemLengthMm}
                  unit="mm"
                  testId="stem"
                  pressed={cockpitPart === 'stem'}
                  onPress={() => pickCockpitPart('stem')}
                />
                <Readout
                  label="Bar width"
                  value={spec.barWidthMm}
                  unit="mm"
                  testId="bar-width"
                  pressed={cockpitPart === 'width'}
                  onPress={() => pickCockpitPart('width')}
                />
              </div>
              {cockpitPart === 'spacers' && (
                <Ruler
                  label="Spacers"
                  min={0}
                  max={SPACER_MAX}
                  step={SPACER_STEP}
                  numberEvery={10}
                  value={spec.spacersMm}
                  onChange={(mm) => change((s) => ({ ...s, spacersMm: mm }))}
                />
              )}
              {cockpitPart === 'stem' && (
                <Ruler
                  label="Stem length"
                  min={STEM_MIN}
                  max={STEM_MAX}
                  step={STEM_STEP}
                  numberEvery={10}
                  value={spec.stemLengthMm}
                  onChange={(mm) => change((s) => ({ ...s, stemLengthMm: mm }))}
                />
              )}
              {cockpitPart === 'width' && (
                <Ruler
                  label="Bar width"
                  min={BAR_WIDTH_MIN}
                  max={BAR_WIDTH_MAX}
                  step={BAR_WIDTH_STEP}
                  numberEvery={20}
                  value={spec.barWidthMm}
                  onChange={(mm) => change((s) => ({ ...s, barWidthMm: mm }))}
                />
              )}
              <Row label="Type">
                <Segmented
                  label="Cockpit type"
                  options={['two-piece', 'one-piece'] as const}
                  value={spec.cockpit}
                  onChange={(cockpit) => change((s) => ({ ...s, cockpit }))}
                  format={(kind) => (kind === 'one-piece' ? 'One piece' : 'Stem + bar')}
                />
                <span className="aside" data-testid="bar-move">
                  Bar <b>{bar.reach}</b> fwd <b>{bar.stack}</b> up
                </span>
              </Row>
              <Row label="Angle">
                {onePiece ? (
                  <span className="aside" data-testid="one-piece-angle">
                    {degrees(ONE_PIECE_ANGLE)}, set by the one-piece bar
                  </span>
                ) : (
                  <Segmented
                    label="Stem angle"
                    options={STEM_ANGLES}
                    value={spec.stemAngleDeg as (typeof STEM_ANGLES)[number]}
                    onChange={(deg) => change((s) => ({ ...s, stemAngleDeg: deg }))}
                    format={degrees}
                  />
                )}
                <span className="aside quiet">Preview, not a bike fit</span>
              </Row>
            </>
          )}

          {tab === 'saddle' && (
            <>
              <div className="readouts">
                <Readout
                  label="Saddle height"
                  value={spec.saddleHeightMm}
                  unit="mm"
                  testId="saddle-height"
                  note={`${signed(spec.saddleHeightMm - start.saddleHeightMm) || 'as fitted'}`}
                />
                <Readout
                  label="Post showing"
                  value={postShowing(spec)}
                  unit="mm"
                  testId="post"
                  note="above the frame"
                />
              </div>
              <Ruler
                label="Saddle height"
                min={range.min}
                max={range.max}
                step={5}
                tickEvery={10}
                numberEvery={50}
                value={spec.saddleHeightMm}
                onChange={(mm) => change((s) => ({ ...s, saddleHeightMm: mm }))}
              />
              <Row label="Cover">
                <Swatches
                  label="Saddle colour"
                  options={SADDLES}
                  value={spec.saddle}
                  onChange={(saddle) => change((s) => ({ ...s, saddle }))}
                />
              </Row>
            </>
          )}

          {tab === 'extras' && (
            <>
              <Row label="Cages">
                <Segmented
                  label="Bottle cages"
                  options={[0, 1, 2] as const}
                  value={spec.cages}
                  onChange={(cages) => change((s) => ({ ...s, cages }))}
                  format={(n) => ['None', 'One', 'Two'][n]}
                />
              </Row>
              <Row label="Bottle">
                <Segmented
                  label="Bottle size"
                  options={[500, 750] as const}
                  value={spec.bottleMl}
                  onChange={(bottleMl) => change((s) => ({ ...s, bottleMl }))}
                  format={(ml) => `${ml} ml`}
                />
              </Row>
              <p className={bottles?.flag ? 'report flag' : 'report'} data-testid="bottles">
                {bottles ? bottles.text : 'Fit a cage to see how a bottle sits in this frame.'}
              </p>
              <p className="fine">
                A side view cannot show room across the bike, so this can find a clash, not rule one out.
              </p>
            </>
          )}

          {tab === 'colour' && (
            <>
              <Row label="Frame">
                <Swatches
                  label="Frame finish"
                  options={FINISHES}
                  value={spec.finish}
                  onChange={(finish) => change((s) => ({ ...s, finish }))}
                />
              </Row>
              <Row label="Tape">
                <Swatches
                  label="Bar tape"
                  options={TAPES}
                  value={spec.tape}
                  onChange={(tape) => change((s) => ({ ...s, tape }))}
                />
              </Row>
              <Row label="Room">
                <Segmented
                  label="Backdrop"
                  options={['showroom', 'white'] as const}
                  value={backdrop}
                  onChange={setBackdrop}
                  format={(b) => (b === 'white' ? 'White studio' : 'Showroom')}
                />
                <span className="aside" data-testid="finish">
                  {FINISHES[spec.finish].label} · {TAPES[spec.tape].label} tape
                </span>
              </Row>
            </>
          )}
        </div>

        <nav className="tabs" aria-label="Part families">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className="tab"
              aria-current={tab === t.id ? 'true' : undefined}
              onClick={() => openTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </section>

      {over && tab !== 'wheels' && <p className="visually-hidden">A rim is over the UCI road-race limit.</p>}
      <p className="notice" role="status" hidden={!notice}>
        {notice?.text}
      </p>
      {failed && (
        <p className="failed" role="alert">
          This device could not start 3D graphics, so the bike cannot be shown here.
        </p>
      )}
    </div>
  );
}
