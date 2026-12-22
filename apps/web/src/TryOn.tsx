import { useEffect, useMemo, useRef, useState } from 'react';
import { BIKES, WHEELSETS, type Wheelset } from '@fitting-room/catalogue';
import {
  measureBike,
  RIM_EDGE_RADIUS_MM,
  type BikeReading,
  type Ruler as RulerName,
} from '@fitting-room/core';
import { DEPTH_MAX, DEPTH_MIN, UCI_LIMIT } from './showroom/spec.ts';
import { PhotoView } from './tryon/PhotoView.tsx';
import {
  drawnSample,
  loadSamples,
  photoFrom,
  photoFromFile,
  sampleUrl,
  type Sample,
  type WorkingPhoto,
} from './tryon/photo.ts';
import { bikeBox, greyOf, read, readFromTaps, rimWheel, type Grey } from './tryon/reading.ts';
import { Readout, Row, Segmented, Strip } from './ui/controls.tsx';
import { Ruler } from './ui/Ruler.tsx';

/*
 * The first screen: a photo of a bike, measured, with its rims made deeper or shallower at true
 * scale as a ruler is dragged. The rider's own photo is read in the page and never leaves it.
 *
 * This is the brief's loop: photo, ruler, try, compare.
 */

type Tab = 'photo' | 'wheels' | 'bike' | 'ruler';
const TABS: { id: Tab; label: string }[] = [
  { id: 'photo', label: 'Photo' },
  { id: 'wheels', label: 'Wheels' },
  { id: 'bike', label: 'Bike' },
  { id: 'ruler', label: 'Ruler' },
];

type WheelName = 'rear' | 'front';
const WHEEL_LABEL: Record<WheelName, string> = { rear: 'Rear rim', front: 'Front rim' };

const AS_IS = 'as-is';
const WHEEL_CHOICES = [
  { id: AS_IS, over: 'Your rims', name: 'By the ruler' },
  ...WHEELSETS.map((w) => ({ id: w.id, over: w.maker, name: w.name })),
];
const NOT_NAMED = 'not-named';
const BIKE_CHOICES = [
  { id: NOT_NAMED, over: 'Bike', name: 'Not named' },
  ...BIKES.map((b) => ({ id: b.id, over: b.maker, name: b.name })),
];
const TYRES = [0, 25, 28, 30, 32, 35, 40, 45, 50, 55] as const;

/** What each ruler means, in a sentence for the rider. */
const BY: Record<RulerName, string> = {
  'rim edge':
    'Scale read from the line where tyre meets rim, which is 317 mm from the hub on any 700c wheel.',
  wheelbase: 'Scale set from the maker’s wheelbase for the bike and size you named.',
  'tyre size': 'Scale worked out from the tyre size you gave. Tyres vary, so allow a few millimetres.',
  'typical tyre':
    'Scale guessed from a typical 30 mm tyre, because where tyre meets rim does not show. Give your tyre size or name your bike to tighten it.',
};

/** A sample photo, with what is known about the bike in it. */
const sampleOf = (sample: Sample): Promise<WorkingPhoto> =>
  photoFrom(sampleUrl(sample.image), sample.label).then((p) => ({
    ...p,
    known: { bike: sample.bike, size: sample.size, tyreMm: sample.tyreMm },
  }));

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const host = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];

/** What a wheelset's published tyre sizes say about a tyre. Never that it fits. */
function tyreReport(set: Wheelset, tyreMm: number): { text: string; flag: boolean } | null {
  const least = set.tyreMinMm?.value;
  const most = set.tyreMaxMm?.value;
  if (least === undefined && most === undefined) return null;
  if (least !== undefined && tyreMm < least)
    return {
      text: `${set.maker} lists ${least} mm as the narrowest tyre for this rim. Yours is ${tyreMm} mm.`,
      flag: true,
    };
  if (most !== undefined && tyreMm > most)
    return {
      text: `${set.maker} lists ${most} mm as the widest tyre for this rim. Yours is ${tyreMm} mm.`,
      flag: true,
    };
  return { text: `Published tyre sizes show no conflict with a ${tyreMm} mm tyre.`, flag: false };
}

export function TryOn() {
  const [photo, setPhoto] = useState<WorkingPhoto | null>(null);
  const [status, setStatus] = useState<'opening' | 'reading' | 'ready' | 'lost' | 'failed'>('opening');
  const [reading, setReading] = useState<BikeReading | null>(null);
  const grey = useRef<Grey | null>(null);
  const [taps, setTaps] = useState<{ x: number; y: number }[]>([]);
  const [tapping, setTapping] = useState(false);
  const [samples, setSamples] = useState<Sample[]>([]);

  const [bikeId, setBikeId] = useState<string>(NOT_NAMED);
  const [sizeId, setSizeId] = useState<string | null>(null);
  const [tyreMm, setTyreMm] = useState(0);
  const [facesLeft, setFacesLeft] = useState(false);

  const [depth, setDepth] = useState<Record<WheelName, number | null>>({ rear: null, front: null });
  const [wheelsetId, setWheelsetId] = useState<string>(AS_IS);
  const [which, setWhich] = useState<WheelName>('rear');
  const [both, setBoth] = useState(true);

  const [tab, setTab] = useState<Tab>('wheels');
  const [held, setHeld] = useState(false);
  const [showRings, setShowRings] = useState(false);
  const [flash, setFlash] = useState(false);
  const [whole, setWhole] = useState(false);
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const say = (text: string) => setNotice((was) => ({ text, id: (was?.id ?? 0) + 1 }));
  useEffect(() => {
    if (!notice) return;
    const leave = window.setTimeout(() => setNotice(null), 5200);
    return () => window.clearTimeout(leave);
  }, [notice]);

  /** Shows the rings just found for a moment, so the rider sees what was measured. Not for those who asked for stillness. */
  const showFound = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setFlash(true);
    window.setTimeout(() => setFlash(false), 2200);
  };

  /** Takes a photo in: shows it at once, then reads it. */
  const take = (wait: Promise<WorkingPhoto> | WorkingPhoto) => {
    setStatus((s) => (s === 'opening' ? s : 'reading'));
    void Promise.resolve(wait)
      .then((next) => {
        setPhoto(next);
        setReading(null);
        setTaps([]);
        setTapping(false);
        setDepth({ rear: null, front: null });
        setWheelsetId(AS_IS);
        setBikeId(next.known?.bike ?? NOT_NAMED);
        setSizeId(next.known?.size ?? null);
        setTyreMm(next.known?.tyreMm ?? 0);
        setFacesLeft(false);
        setWhole(false);
        setStatus('reading');
        // let the photo reach the screen before the ruler takes the page's attention for a moment
        window.setTimeout(() => {
          const g = greyOf(next);
          grey.current = g;
          const found = read(g);
          setReading(found);
          setStatus(found ? 'ready' : 'lost');
          if (found) {
            showFound();
          }
        }, 60);
      })
      .catch(() => {
        setStatus('failed');
      });
  };

  // On opening: a sample already in try-on. A rider's own photo, where this build carries one;
  // the drawn bike where it does not.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void loadSamples().then((list) => {
      setSamples(list);
      take(list[0] ? sampleOf(list[0]) : drawnSample());
    });
  });

  const bike = BIKES.find((b) => b.id === bikeId) ?? null;
  const size = bike?.sizes.find((s) => s.id === sizeId) ?? null;
  const chart = size?.wheelbaseMm.value;
  const measure = useMemo(() => {
    if (!reading) return null;
    const named = BIKES.find((b) => b.id === bikeId)?.sizes.find((s) => s.id === sizeId);
    return measureBike(reading, { tyreMm: tyreMm || undefined, wheelbaseMm: named?.wheelbaseMm.value });
  }, [reading, tyreMm, bikeId, sizeId]);

  // Which wheel is the rear: the left one in the usual drive-side photo.
  const sideOf = (name: WheelName) =>
    ((name === 'rear') !== facesLeft ? 'left' : 'right') as 'left' | 'right';
  const asRead = (name: WheelName) => (measure ? measure[sideOf(name)].rimDepthMm : 0);
  const shown = (name: WheelName) => depth[name] ?? Math.round(asRead(name));

  const wheels = useMemo(
    () =>
      reading && measure
        ? [rimWheel(reading.left, measure.left), rimWheel(reading.right, measure.right)]
        : [],
    [reading, measure],
  );
  const inner = useMemo(() => {
    if (!reading || !measure) return [];
    return (['left', 'right'] as const).map((side) => {
      const name: WheelName = (side === 'left') !== facesLeft ? 'rear' : 'front';
      const mm = depth[name];
      return mm === null ? reading[side].inner.r : (RIM_EDGE_RADIUS_MM - mm) * measure[side].pxPerMm;
    });
  }, [reading, measure, depth, facesLeft]);
  const frame = useMemo(
    () => (photo && reading && !whole ? bikeBox(photo, reading) : null),
    [photo, reading, whole],
  );
  const rings = useMemo(
    () => (reading && measure && (showRings || flash || tab === 'ruler') ? { reading, measure } : null),
    [reading, measure, showRings, flash, tab],
  );

  const named = WHEELSETS.find((w) => w.id === wheelsetId) ?? null;
  const changed = depth.rear !== null || depth.front !== null;
  const gravel = bike?.family === 'gravel' || named?.use === 'gravel';

  const setRim = (mm: number) => {
    setWheelsetId(AS_IS);
    setDepth((was) => {
      const next = { ...was, [which]: mm };
      if (both) {
        // the other rim moves by the same amount, which keeps a staggered pair staggered
        const other: WheelName = which === 'rear' ? 'front' : 'rear';
        const moved = mm - Math.round(asRead(which));
        next[other] = Math.min(DEPTH_MAX, Math.max(DEPTH_MIN, Math.round(asRead(other)) + moved));
      }
      return next;
    });
  };

  const pickWheelset = (id: string) => {
    setWheelsetId(id);
    const set = WHEELSETS.find((w) => w.id === id);
    setDepth(
      set ? { rear: set.rear.depthMm.value, front: set.front.depthMm.value } : { rear: null, front: null },
    );
  };

  const pickBike = (id: string) => {
    setBikeId(id);
    const next = BIKES.find((b) => b.id === id);
    if (!next) {
      setSizeId(null);
      return;
    }
    // the size whose chart wheelbase is nearest what the photo reads: a first guess to correct
    const blind = reading ? measureBike(reading, { tyreMm: tyreMm || undefined }).wheelbaseMm : 0;
    const nearest = next.sizes.reduce((p, q) =>
      Math.abs(q.wheelbaseMm.value - blind) < Math.abs(p.wheelbaseMm.value - blind) ? q : p,
    );
    setSizeId(nearest.id);
  };

  const tapped = (x: number, y: number) => {
    if (!photo || !grey.current) return;
    const next = [...taps, { x, y }];
    if (next.length < 2) {
      setTaps(next);
      return;
    }
    const found = readFromTaps(grey.current, next[0], next[1]);
    setTaps([]);
    if (found) {
      setReading(found);
      setStatus('ready');
      setTapping(false);
      setDepth({ rear: null, front: null });
      setWheelsetId(AS_IS);
      showFound();
    } else {
      say('No wheel could be made out there. Tap the middle of each wheel, one after the other.');
    }
  };

  const askTaps = status === 'lost' || tapping;
  // A ring followed under half-way round a wheel is a reading to hold loosely.
  const faint = reading ? Math.min(reading.left.inner.support, reading.right.inner.support) < 0.5 : false;
  const report = named && tyreMm ? tyreReport(named, tyreMm) : null;
  const tilt = measure ? Math.round(measure.tiltDeg) : 0;

  return (
    <div className="app tryon">
      <header className="top">
        <div className="mark">
          <h1>Fitting Room</h1>
          <span>Your bike, to scale</span>
        </div>
        <button className="pill" type="button" onClick={() => picker.current?.click()}>
          Use my photo
        </button>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          className="visually-hidden"
          tabIndex={-1}
          aria-label="A photo of your bike, taken from the side"
          data-testid="picker"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) take(photoFromFile(file));
          }}
        />
      </header>

      <div className="hud">
        <p className="hud-note" data-testid="summary">
          <span className="name">{photo ? photo.label : 'Opening'}</span>
          {measure && (
            <>
              <span className="name"> · </span>wheelbase{' '}
              <b data-testid="wheelbase">{Math.round(measure.wheelbaseMm)}</b> mm · camera{' '}
              <b data-testid="tilt">{tilt}°</b> off square
            </>
          )}
        </p>
      </div>

      <div className="photo-stage-wrap">
        {photo && (
          <PhotoView
            photo={photo}
            wheels={wheels}
            inner={inner}
            original={held}
            rings={rings}
            frame={frame}
            taps={taps}
            onTap={askTaps ? tapped : undefined}
            onHold={setHeld}
            label={
              measure
                ? `${photo.label}. Rear rim ${shown('rear')} millimetres deep, front rim ${shown('front')}.`
                : photo.label
            }
          />
        )}
        {held && changed && <p className="badge">As photographed</p>}
        {changed && status === 'ready' && (
          <button
            type="button"
            className="pill small compare"
            aria-pressed={held}
            onPointerDown={() => setHeld(true)}
            onPointerUp={() => setHeld(false)}
            onPointerLeave={() => setHeld(false)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') setHeld(true);
            }}
            onKeyUp={() => setHeld(false)}
            onBlur={() => setHeld(false)}
          >
            Hold to compare
          </button>
        )}
        {status === 'reading' && (
          <p className="stage-note" role="status">
            Measuring by the wheels
          </p>
        )}
        {askTaps && (
          <p className="stage-note" role="status" data-testid="ask-taps">
            {status === 'lost' ? 'Two wheels could not be made out. ' : ''}
            Tap the middle of each wheel{taps.length === 1 ? ': one more' : ''}.
          </p>
        )}
        {status === 'failed' && (
          <p className="stage-note" role="alert">
            That file could not be opened as a photo.
          </p>
        )}
      </div>

      <section className="tray" aria-label="Parts">
        <div className="panel" data-tab={tab}>
          {tab === 'photo' && (
            <>
              {samples.length > 0 && (
                <Strip
                  label="Sample photo"
                  options={samples.map((sample) => ({
                    id: sample.image,
                    over: 'Sample',
                    name: sample.label,
                  }))}
                  value={samples.find((sample) => sample.label === photo?.label)?.image ?? ''}
                  onChange={(image) => {
                    const next = samples.find((sample) => sample.image === image);
                    if (next) take(sampleOf(next));
                  }}
                />
              )}
              <ol className="rules" aria-label="How to take the photo">
                <li>Drive side</li>
                <li>Square-on</li>
                <li>Whole bike in frame</li>
              </ol>
              <Row label="Photo">
                <button type="button" className="pill small" onClick={() => picker.current?.click()}>
                  Take or choose
                </button>
                <a className="pill small" href="?showroom">
                  3D showroom
                </a>
              </Row>
              <p className="fine" data-testid="photo-note">
                Your photo is measured on this device by its own wheels. It is not sent anywhere.
              </p>
            </>
          )}

          {tab === 'wheels' && (
            <>
              <Strip label="Wheelset" options={WHEEL_CHOICES} value={wheelsetId} onChange={pickWheelset} />
              <div className={named ? 'readouts compact' : 'readouts'}>
                {(['rear', 'front'] as const).map((name) => {
                  const diff = shown(name) - Math.round(asRead(name));
                  return (
                    <Readout
                      key={name}
                      label={WHEEL_LABEL[name]}
                      value={measure ? shown(name) : '–'}
                      unit="mm"
                      testId={`depth-${name}`}
                      pressed={named || !measure ? undefined : which === name}
                      onPress={named || !measure ? undefined : () => setWhich(name)}
                      note={
                        !measure ? (
                          'not read yet'
                        ) : !gravel && shown(name) > UCI_LIMIT ? (
                          <em>Over UCI road limit</em>
                        ) : named ? (
                          `claimed · yours ${Math.round(asRead(name))}`
                        ) : diff ? (
                          `${signed(diff)} from ${Math.round(asRead(name))}`
                        ) : faint ? (
                          'about, as photographed'
                        ) : (
                          'as photographed'
                        )
                      }
                    />
                  );
                })}
                {!named && measure && (
                  <label className="check">
                    <input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} />
                    <span>Both</span>
                  </label>
                )}
              </div>
              {named ? (
                <p className="facts" data-testid="rim-facts">
                  Rim <b>{named.front.internalMm.value}</b> inside <b>{named.front.externalMm.value}</b>{' '}
                  outside · pair <b>{named.weightG.value}</b> g ·{' '}
                  <a
                    className="link"
                    href={named.rear.depthMm.source}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {host(named.rear.depthMm.source)}
                  </a>
                </p>
              ) : (
                measure && (
                  <Ruler
                    label={`${WHEEL_LABEL[which]} depth`}
                    min={DEPTH_MIN}
                    max={DEPTH_MAX}
                    step={1}
                    tickEvery={5}
                    numberEvery={10}
                    value={shown(which)}
                    onChange={setRim}
                    mark={gravel ? undefined : { value: UCI_LIMIT, label: 'UCI' }}
                  />
                )
              )}
              {report ? (
                <p className={report.flag ? 'report flag' : 'report quiet'} data-testid="tyres">
                  {report.text}
                </p>
              ) : (
                <p className="fine" data-testid="wheels-note">
                  {named
                    ? `Your own rims, redrawn as deep as ${named.maker} publishes. The lettering is still your wheels’.`
                    : 'Your own rims, redrawn to scale. Nothing outside the wheels changes. Press and hold the photo to see it as taken.'}
                </p>
              )}
            </>
          )}

          {tab === 'bike' && (
            <>
              <Strip label="Bike" options={BIKE_CHOICES} value={bikeId} onChange={pickBike} />
              {bike && (
                <Row label="Size">
                  <Segmented
                    label="Frame size"
                    options={bike.sizes.map((s) => s.id)}
                    value={sizeId ?? bike.sizes[0].id}
                    onChange={setSizeId}
                  />
                </Row>
              )}
              <Row label="Tyre">
                <Segmented
                  label="Tyre width"
                  options={TYRES}
                  value={tyreMm as (typeof TYRES)[number]}
                  onChange={setTyreMm}
                  format={(mm) => (mm ? String(mm) : 'Not sure')}
                />
              </Row>
              <div className="readouts compact">
                <Readout
                  label="Wheelbase"
                  value={measure ? Math.round(measure.wheelbaseMm) : '–'}
                  unit="mm"
                  testId="wheelbase-read"
                  note={chart ? `chart ${chart}` : 'read off the photo'}
                />
                <Readout
                  label="Rear rim"
                  value={measure ? Math.round(asRead('rear')) : '–'}
                  unit="mm"
                  note="as photographed"
                />
                <Readout
                  label="Front rim"
                  value={measure ? Math.round(asRead('front')) : '–'}
                  unit="mm"
                  note="as photographed"
                />
              </div>
              <p className="fine" data-testid="bike-note">
                {bike
                  ? `Naming the bike lets ${bike.maker}’s wheelbase check the scale. Its numbers are published figures.`
                  : 'Naming your bike and tyre is optional. It tightens the scale: check the readings against numbers you know.'}
              </p>
            </>
          )}

          {tab === 'ruler' && (
            <>
              <div className="readouts compact">
                <Readout
                  label="Rear rim"
                  value={measure ? asRead('rear').toFixed(1) : '–'}
                  unit="mm"
                  testId="read-rear"
                  note="read"
                />
                <Readout
                  label="Front rim"
                  value={measure ? asRead('front').toFixed(1) : '–'}
                  unit="mm"
                  testId="read-front"
                  note="read"
                />
                <Readout
                  label="Tyre stands"
                  value={measure?.left.tyreStandsMm != null ? Math.round(measure.left.tyreStandsMm) : '–'}
                  unit="mm"
                  note="above the rim"
                />
              </div>
              <p className="fine" data-testid="ruler-note">
                {measure ? BY[measure[sideOf('rear')].ruler] : 'The photo has not been read yet.'}
                {measure && tilt >= 25
                  ? ` Taken from about ${tilt}° to one side: the shapes are corrected, the readings less sure.`
                  : ''}
                {faint
                  ? ' A rim’s inner edge was hard to follow in this photo, so allow several millimetres.'
                  : ''}
              </p>
              <Row label="Show">
                <button
                  type="button"
                  className="pill small"
                  aria-pressed={showRings}
                  onClick={() => setShowRings((v) => !v)}
                >
                  Rings
                </button>
                <button
                  type="button"
                  className="pill small"
                  aria-pressed={whole}
                  onClick={() => setWhole((v) => !v)}
                >
                  Whole photo
                </button>
              </Row>
              <Row label="Fix">
                <button
                  type="button"
                  className="pill small"
                  aria-pressed={facesLeft}
                  onClick={() => setFacesLeft((v) => !v)}
                >
                  Faces left
                </button>
                <button
                  type="button"
                  className="pill small"
                  aria-pressed={tapping}
                  onClick={() => {
                    setTaps([]);
                    setTapping((v) => !v);
                  }}
                >
                  Tap the wheels
                </button>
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
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </section>

      <p className="notice" role="status" hidden={!notice}>
        {notice?.text}
      </p>
    </div>
  );
}
