import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GROUPSETS, WHEELSETS } from '@fitting-room/catalogue';
import { loadManifest, photoUrl, type PhotoManifest } from './photo/manifest.ts';
import { FINISHES, SADDLES, TAPES } from './showroom/materials.ts';
import {
  barChange,
  bottleReport,
  gears,
  overUci,
  overUciLimit,
  postShowing,
  sourcesOf,
  tyreReport,
  uciApplies,
  wheelbase,
} from './showroom/readouts.ts';
import {
  BAR_WIDTH_MAX,
  BAR_WIDTH_MIN,
  BAR_WIDTH_STEP,
  DEPTH_MAX,
  DEPTH_MIN,
  FRAMES,
  ONE_PIECE_ANGLE,
  SPACER_MAX,
  SPACER_STEP,
  STEM_ANGLES,
  STEM_MAX,
  STEM_MIN,
  STEM_STEP,
  UCI_LIMIT,
  frameOf,
  groupsetOf,
  rimWidthOf,
  saddleRange,
  sizeOf,
  startingSpec,
  wheelsetOf,
  withBike,
  withGroupset,
  withRimDepth,
  withSize,
  withWheelset,
  type BikeSpec,
  type FrameFamily,
  type WheelName,
} from './showroom/spec.ts';
import type { Backdrop, Insets, ViewId } from './showroom/stage.ts';
import { Readout, Row, Segmented, Sheet, Strip, Swatches } from './ui/controls.tsx';
import { PhotoStage } from './ui/PhotoStage.tsx';
import { Ruler } from './ui/Ruler.tsx';
import { ShowroomCanvas } from './ui/ShowroomCanvas.tsx';

/*
 * The showroom: one bike on a polished floor, and a tray of parts under the thumb. Seven tabs:
 * the bike itself, then its parts: Wheels, Gears, Cockpit, Saddle, Extras, Colour. Each holds a
 * few rows of options, and every change shows at once, in millimetres.
 *
 * A named bike or part brings its maker's published numbers, and the Sources sheet says where
 * each was read. The shapes on the floor are always this app's own.
 */

const TABS = [
  { id: 'bike', label: 'Bike', view: 'side' },
  { id: 'wheels', label: 'Wheels', view: 'side' },
  { id: 'gears', label: 'Gears', view: 'drive' },
  { id: 'cockpit', label: 'Cockpit', view: 'cockpit' },
  { id: 'saddle', label: 'Saddle', view: 'saddle' },
  { id: 'extras', label: 'Extras', view: 'frame' },
  { id: 'colour', label: 'Colour', view: 'quarter' },
] as const satisfies readonly { id: string; label: string; view: ViewId }[];
type TabId = (typeof TABS)[number]['id'];

/** A view of the bike: one of the 3D camera's, or the maker's own photo. */
type Look = ViewId | 'photo';

const VIEWS: readonly { id: Look; label: string }[] = [
  { id: 'side', label: 'Side' },
  { id: 'quarter', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
];

type CockpitPart = 'spacers' | 'stem' | 'width';

const WHEEL_LABEL: Record<WheelName, string> = { rear: 'Rear rim', front: 'Front rim' };
const FAMILY: Record<FrameFamily, string> = {
  aero: 'aero road',
  'all-round': 'all-round road',
  gravel: 'gravel',
};
/** The choice that stands for "no named part": a plain one of this app's own. */
const PLAIN = 'plain';
const signed = (n: number) => (n === 0 ? '' : (n > 0 ? '+' : '\u2212') + Math.abs(n));
const degrees = (deg: number) => `${deg > 0 ? '+' : '\u2212'}${Math.abs(deg)}°`;
const span = (teeth: readonly number[]) => `${teeth[0]}\u2013${teeth[teeth.length - 1]}`;

const BIKE_CHOICES = FRAMES.map((f) => ({
  id: f.id,
  over: f.maker ?? 'Sample',
  name: f.maker ? f.name : 'Aero frame',
}));
const WHEEL_CHOICES = [
  { id: PLAIN, over: 'Plain rim', name: 'Any depth' },
  ...WHEELSETS.map((w) => ({ id: w.id, over: w.maker, name: w.name })),
];
const GEAR_CHOICES = [
  { id: PLAIN, over: 'Plain', name: 'Road 2\u00d712' },
  ...GROUPSETS.map((g) => ({ id: g.id, over: g.maker, name: g.name })),
];

export function App() {
  const [spec, setSpec] = useState<BikeSpec>(() => startingSpec());
  const [tab, setTab] = useState<TabId>('wheels');
  const [wheel, setWheel] = useState<WheelName>('rear');
  const [both, setBoth] = useState(true);
  const [cockpitPart, setCockpitPart] = useState<CockpitPart>('spacers');
  const [backdrop, setBackdrop] = useState<Backdrop>('showroom');
  const [look, setLook] = useState<{ view: Look; nonce: number }>({ view: 'quarter', nonce: 0 });
  const [camera, setCamera] = useState<ViewId>('quarter'); // where the 3D camera was last sent
  const [photos, setPhotos] = useState<PhotoManifest | null>(null);
  const [insets, setInsets] = useState<Insets>({ top: 56, right: 0, bottom: 300, left: 0 });
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [frameMs, setFrameMs] = useState<number | null>(null);
  const touched = useRef(false);
  const top = useRef<HTMLElement>(null);
  const tray = useRef<HTMLElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const showTimings = useMemo(() => new URLSearchParams(window.location.search).has('perf'), []);
  // The 3D skin trial is asked for in the address (`?relief`), or by the page that carries the
  // build (a `fr:trial` meta tag), which is how the private preview turns it on.
  const wantRelief = useMemo(
    () =>
      new URLSearchParams(window.location.search).has('relief') ||
      document.querySelector('meta[name="fr:trial"][content~="relief"]') !== null,
    [],
  );
  const start = useMemo(() => startingSpec(spec.size, spec.bike), [spec.size, spec.bike]);
  const frame = frameOf(spec);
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

  // Makers' photos, where this build carries them.
  useEffect(() => {
    let gone = false;
    void loadManifest().then((list) => {
      if (!gone) setPhotos(list);
    });
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const leave = window.setTimeout(() => setNotice(null), 4600);
    return () => window.clearTimeout(leave);
  }, [notice]);

  const say = (text: string) => setNotice((was) => ({ text, id: (was?.id ?? 0) + 1 }));
  const change = (next: (s: BikeSpec) => BikeSpec) => {
    touched.current = true;
    setSpec(next);
  };
  const lookFrom = (view: Look) => {
    touched.current = true;
    if (view !== 'photo') setCamera(view);
    setLook((l) => ({ view, nonce: l.nonce + 1 }));
  };
  /** Whether a bike and a wheelset can be shown as a photo: the bike has one, and so have the wheels, if named. */
  const hasPhoto = (bikeId: string, wheelsetId: string | null) =>
    !!photos?.bikes[bikeId] && (wheelsetId === null || !!photos.wheels[wheelsetId]);
  const openTab = (id: TabId) => {
    setTab(id);
    if ((id === 'bike' || id === 'wheels') && hasPhoto(spec.bike, spec.wheelset)) return lookFrom('photo');
    // bar width only shows from the front
    lookFrom(id === 'cockpit' && cockpitPart === 'width' ? 'bars' : TABS.find((t) => t.id === id)!.view);
  };
  const pickBike = (id: string) => {
    const shot = photos?.bikes[id];
    change((s) => {
      const moved = withBike(s, id);
      // a bike with a photo is shown as shot: in the size the maker photographed
      return shot?.size && frameOf(moved).sizes.some((z) => z.id === shot.size)
        ? withSize(moved, shot.size)
        : moved;
    });
    lookFrom(hasPhoto(id, spec.wheelset) ? 'photo' : 'side');
  };
  const pickSize = (id: string) => {
    change((s) => withSize(s, id));
    if (look.view === 'photo' && photos?.bikes[spec.bike]?.size !== id) {
      lookFrom('side');
      say(`The photo shows size ${photos?.bikes[spec.bike]?.size}. Other sizes are drawn in 3D.`);
    }
  };
  const pickWheelset = (id: string | null) => {
    change((s) => withWheelset(s, id));
    if (hasPhoto(spec.bike, id)) lookFrom('photo');
    else if (look.view === 'photo') {
      lookFrom('side');
      say('No photo of these wheels yet, so they are drawn in 3D.');
    }
  };
  const pickCockpitPart = (part: CockpitPart) => {
    setCockpitPart(part);
    lookFrom(part === 'width' ? 'bars' : 'cockpit');
  };

  const bar = barChange(spec);
  const bottles = bottleReport(spec);
  const tyres = tyreReport(spec);
  const range = saddleRange(size);
  const over = overUciLimit(spec);
  const onePiece = spec.cockpit === 'one-piece';
  const k = size.geometry;
  const named = wheelsetOf(spec);
  const rim = rimWidthOf(spec, 'front');
  const set = groupsetOf(spec);
  const gear = gears(spec);
  const sources = sourcesOf(spec);
  const title = frame.maker ? `${frame.maker} ${frame.name}` : 'Sample frame';
  const shot = photos?.bikes[spec.bike] ?? null;
  const shotWheels = spec.wheelset ? (photos?.wheels[spec.wheelset] ?? null) : null;
  const inPhoto = look.view === 'photo' && shot !== null && (spec.wheelset === null || shotWheels !== null);
  const views = shot ? [{ id: 'photo' as const, label: 'Photo' }, ...VIEWS] : VIEWS;
  // A trial, asked for in the address (`?relief`): the 3D bike wears its maker's photo, made solid.
  // It fits the size that was photographed.
  const skin = useMemo(() => {
    if (!wantRelief || !shot?.skin || shot.size !== spec.size) return null;
    return {
      url: photoUrl(shot.skin),
      place: {
        pxPerMm: shot.pxPerMm,
        squash: shot.squash,
        rear: { cx: shot.wheels.rear.cx, cy: shot.wheels.rear.cy },
        front: { cx: shot.wheels.front.cx, cy: shot.wheels.front.cy },
      },
    };
  }, [wantRelief, shot, spec.size]);
  const sourcesButton = (
    <button type="button" className="link" onClick={() => setSourcesOpen(true)}>
      Sources
    </button>
  );

  return (
    <div className="app" data-backdrop={backdrop}>
      <div className="stage" hidden={inPhoto}>
        <ShowroomCanvas
          spec={spec}
          view={camera}
          viewNonce={look.nonce}
          insets={insets}
          backdrop={backdrop}
          skin={skin}
          label={`A bike in three dimensions: ${title}, size ${size.label}. Rear rim ${spec.rimDepthMm.rear} millimetres deep, front rim ${spec.rimDepthMm.front}.`}
          onFrame={showTimings ? setFrameMs : undefined}
          onFail={setFailed}
        />
      </div>
      {inPhoto && shot && (
        <PhotoStage
          bike={shot}
          wheels={shotWheels}
          depthMm={named ? spec.rimDepthMm : null}
          insets={insets}
          backdrop={backdrop}
          label={`${shot.maker}’s photo of the ${frame.name}${named ? `, with ${named.maker} ${named.name} wheels put in at true scale` : ', as shot'}.`}
        />
      )}

      <header className="top" ref={top}>
        <div className="mark">
          <h1>Fitting Room</h1>
          <span>3D preview</span>
        </div>
        <button
          className="pill"
          type="button"
          onClick={() =>
            say('Measuring your own bike from a photo comes next. Until then, pick a frame under Bike.')
          }
        >
          Use my bike
        </button>
      </header>

      <div className="hud" ref={hud}>
        <p className="hud-note">
          <span data-testid="bike-name">{title}</span> <b data-testid="size">{size.label}</b> · wheelbase{' '}
          <b data-testid="wheelbase">{wheelbase(spec)}</b> mm
        </p>
        {inPhoto && shot && (
          <p className="hud-note" data-testid="credit">
            Photo {shot.maker}
            {shotWheels && ` · wheels ${shotWheels.maker}`} · private preview
          </p>
        )}
        {showTimings && frameMs !== null && (
          <p className="hud-note" data-testid="timings">
            frame {frameMs.toFixed(1)} ms
          </p>
        )}
        <div className="views" role="group" aria-label="View">
          {views.map((v) => (
            <button
              key={v.id}
              type="button"
              className="pill small"
              aria-pressed={v.id === 'photo' ? inPhoto : !inPhoto && look.view === v.id}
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
              <Strip label="Bike" options={BIKE_CHOICES} value={spec.bike} onChange={pickBike} />
              <Row label="Size">
                <Segmented
                  label="Frame size"
                  options={frame.sizes.map((s) => s.id)}
                  value={spec.size}
                  onChange={pickSize}
                />
              </Row>
              <div className="readouts compact">
                <Readout
                  label="Stack"
                  value={k.stackMm}
                  unit="mm"
                  testId="stack"
                  note={frame.maker ? 'claimed' : 'sample'}
                />
                <Readout
                  label="Reach"
                  value={k.reachMm}
                  unit="mm"
                  testId="reach"
                  note={frame.maker ? 'claimed' : 'sample'}
                />
                <Readout
                  label="Wheelbase"
                  value={wheelbase(spec)}
                  unit="mm"
                  note={size.claimedWheelbaseMm ? `chart ${size.claimedWheelbaseMm}` : 'drawn'}
                />
              </div>
              {frame.maker ? (
                <p className="fine" data-testid="frame-note">
                  A generic {FAMILY[frame.family]} frame drawn on {frame.maker}’s published geometry. The
                  shapes are not {frame.maker}’s. {sourcesButton}
                </p>
              ) : (
                <p className="fine" data-testid="frame-note">
                  A sample geometry with ordinary proportions, not any maker’s chart.
                </p>
              )}
            </>
          )}

          {tab === 'wheels' && (
            <>
              <Strip
                label="Wheelset"
                options={WHEEL_CHOICES}
                value={spec.wheelset ?? PLAIN}
                onChange={(id) => pickWheelset(id === PLAIN ? null : id)}
              />
              <div className={named ? 'readouts compact' : 'readouts'}>
                {(['rear', 'front'] as const).map((name) => {
                  const diff = spec.rimDepthMm[name] - start.rimDepthMm[name];
                  if (inPhoto && shot && !named) {
                    return (
                      <Readout
                        key={name}
                        label={WHEEL_LABEL[name]}
                        value={Math.round(shot.wheels[name].depthMm)}
                        unit="mm"
                        testId={`depth-${name}`}
                        note="read off the photo"
                      />
                    );
                  }
                  return (
                    <Readout
                      key={name}
                      label={WHEEL_LABEL[name]}
                      value={spec.rimDepthMm[name]}
                      unit="mm"
                      testId={`depth-${name}`}
                      pressed={named ? undefined : wheel === name}
                      onPress={named ? undefined : () => setWheel(name)}
                      note={
                        overUci(spec, name) ? (
                          <em>Over UCI road limit</em>
                        ) : named ? (
                          'claimed'
                        ) : diff ? (
                          `${signed(diff)} from ${start.rimDepthMm[name]}`
                        ) : (
                          'as fitted'
                        )
                      }
                    />
                  );
                })}
                {!named && !inPhoto && (
                  <label className="check">
                    <input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} />
                    <span>Both</span>
                  </label>
                )}
              </div>
              {inPhoto && shot && !named ? (
                <p className="facts" data-testid="rim-facts">
                  {shot.shows}. Size <b>{shot.size}</b>, wheelbase <b>{shot.wheelbaseMm}</b> mm. Pick a
                  wheelset to see it on this bike. {sourcesButton}
                </p>
              ) : named ? (
                <p className="facts" data-testid="rim-facts">
                  Rim <b>{rim.internalMm}</b> inside <b>{rim.externalMm}</b> outside · pair{' '}
                  <b>{named.weightG.value}</b> g {sourcesButton}
                </p>
              ) : (
                <Ruler
                  label={`${WHEEL_LABEL[wheel]} depth`}
                  min={DEPTH_MIN}
                  max={DEPTH_MAX}
                  step={1}
                  tickEvery={5}
                  numberEvery={10}
                  value={spec.rimDepthMm[wheel]}
                  onChange={(mm) => change((s) => withRimDepth(s, wheel, mm, both))}
                  mark={uciApplies(spec) ? { value: UCI_LIMIT, label: 'UCI' } : undefined}
                />
              )}
              {inPhoto ? (
                <p className="fine" data-testid="photo-note">
                  Only the rims and spokes change. The frame, tyres, chain and brakes are the photo’s own;
                  other tyres and sizes are drawn in 3D.
                </p>
              ) : (
                <Row label="Tyre">
                  <Segmented
                    label="Tyre width"
                    options={frame.tyreWidths}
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
              )}
              {tyres && !inPhoto && (
                <p className={tyres.flag ? 'report flag' : 'report quiet'} data-testid="tyres">
                  {tyres.text}
                </p>
              )}
            </>
          )}

          {tab === 'gears' && (
            <>
              <Strip
                label="Groupset"
                options={GEAR_CHOICES}
                value={spec.groupset ?? PLAIN}
                onChange={(id) => change((s) => withGroupset(s, id === PLAIN ? null : id))}
              />
              <div className="readouts compact">
                <Readout label="Chainrings" value={gear.rings} testId="rings" />
                <Readout label="Cassette" value={gear.cassette} testId="cassette" />
                <Readout label="Gears" value={gear.count} testId="gear-count" />
              </div>
              {set && (
                <>
                  <Row label="Rings">
                    <Segmented
                      label="Chainrings"
                      options={set.chainrings.map((_, i) => i)}
                      value={spec.chainrings}
                      onChange={(chainrings) => change((s) => ({ ...s, chainrings }))}
                      format={(i) => set.chainrings[i].value.join('/')}
                    />
                  </Row>
                  <Row label="Cogs">
                    <Segmented
                      label="Cassette"
                      options={set.cassettes.map((_, i) => i)}
                      value={spec.cassette}
                      onChange={(cassette) => change((s) => ({ ...s, cassette }))}
                      format={(i) => span(set.cassettes[i].value)}
                    />
                  </Row>
                </>
              )}
              <p className="fine" data-testid="gears-note">
                {set ? (
                  <>
                    {set.note ?? `${set.maker}’s published tooth counts, drawn as plain parts.`}{' '}
                    {sourcesButton}
                  </>
                ) : (
                  'An ordinary road set with no maker’s name. Pick a groupset to fit its published chainrings and cassettes.'
                )}
              </p>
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

      <Sheet title="Sources" open={sourcesOpen} onClose={() => setSourcesOpen(false)}>
        <p>
          Every number of a named bike or part is a published figure: a claim, not a measurement of ours. Each
          is listed with the page it was read on and the day.
        </p>
        {sources.length === 0 && (
          <p data-testid="no-sources">
            Nothing named is fitted. The sample frame, a rim dialled by hand and the plain gears are made up,
            with ordinary proportions.
          </p>
        )}
        {sources.map((part) => (
          <section key={part.part} className="source">
            <h3>{part.part}</h3>
            {part.pages.map((page) => (
              <div key={page.url} className="source-page">
                <p className="source-items">{page.items.join(' · ')}</p>
                <p className="source-from">
                  Read {page.readOn} on{' '}
                  <a href={page.url} target="_blank" rel="noreferrer noopener">
                    {page.host}
                  </a>
                  {page.how === 'extract' && <em> · provisional</em>}
                </p>
              </div>
            ))}
            {part.note && <p className="source-note">{part.note}</p>}
          </section>
        ))}
        {shot && (
          <section className="source">
            <h3>Photos</h3>
            <div className="source-page">
              <p className="source-items">{shot.shows}</p>
              <p className="source-from">
                {shot.maker}’s photo, found {photos?.readOn} on{' '}
                <a href={shot.page} target="_blank" rel="noreferrer noopener">
                  {shot.page.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                </a>
              </p>
            </div>
            {shotWheels && named && (
              <div className="source-page">
                <p className="source-items">
                  {named.maker} {named.name}
                </p>
                <p className="source-from">
                  {shotWheels.maker}’s photos, found {photos?.readOn} on{' '}
                  <a href={shotWheels.page} target="_blank" rel="noreferrer noopener">
                    {shotWheels.page.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                  </a>
                </p>
              </div>
            )}
            <p className="source-note">
              The photos are the makers’ own and are shown in this private preview only. The scale is{' '}
              {shot.scaleFrom}. {shot.sizeNote}
            </p>
          </section>
        )}
        {sources.some((part) => part.pages.some((page) => page.how === 'extract')) && (
          <p>
            Provisional means the figure was read from a search engine’s extract of the page. It will be read
            again from the page itself before anyone should rely on it.
          </p>
        )}
        <p>
          Makers’ names identify their products. The shapes and the lettering in the showroom are this app’s
          own, not the makers’ designs or logos, and Fitting Room is not affiliated with any of them.
        </p>
      </Sheet>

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
