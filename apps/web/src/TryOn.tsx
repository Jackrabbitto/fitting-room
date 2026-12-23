import { useEffect, useMemo, useRef, useState } from 'react';
import { BIKES, type Wheelset } from '@fitting-room/catalogue';
import {
  innerRadius,
  measureBike,
  tyreStandsMm,
  tyreWidthMm,
  type BikeReading,
  type BikeStudy,
  type ReadyPicture,
  type Ruler as RulerName,
} from '@fitting-room/core';
import { DEPTH_MAX, DEPTH_MIN, UCI_LIMIT } from './showroom/spec.ts';
import { PhotoView, type Fitted, type Retyred } from './tryon/PhotoView.tsx';
import {
  drawnSample,
  loadSamples,
  photoFrom,
  photoFromFile,
  sampleUrl,
  type Sample,
  type WorkingPhoto,
} from './tryon/photo.ts';
import { loadWheels, wheelPicture, type WheelChoice } from './tryon/pictures.ts';
import { bikeBox, greyOf, read, rimWheel } from './tryon/reading.ts';
import { unpackStudy, type SavedStudy } from './tryon/study.ts';
import { TyrePanel } from './tryon/TyrePanel.tsx';
import {
  AS_IT_IS,
  carriedOver,
  reportOf,
  shownOn,
  tagOf,
  tyreWords,
  wallsFor,
  type OwnTyre,
  type TyreChoice,
} from './tryon/tyres.ts';
import { both, WheelFacts } from './tryon/WheelFacts.tsx';
import { WheelStrip, YOURS } from './tryon/WheelStrip.tsx';
import { BikeWork, Overtaken, type ReadyWheels } from './tryon/work.ts';
import { Readout, Row, Segmented, Sheet, Strip } from './ui/controls.tsx';
import { Ruler } from './ui/Ruler.tsx';

/*
 * The first screen: a photo of a bike, and other wheels on it.
 *
 * Picking a wheel puts that wheel on: the maker's own picture of it, at its published depth, behind
 * the fork, the stays and the chain. The photo is measured by its own wheels so that all of it is
 * to scale. Everything is worked out on the rider's device, and the photo never leaves it.
 *
 * A wheel that will not take the tyres on the bike is shown on the nearest size its maker gives, and
 * the frame maker's widest is set beside it. Whether to run it is the rider's to decide.
 *
 * Every control on a main tab changes the picture. What only feeds the measuring (which bike it
 * is, which tyres are on it) is kept behind the Measure tab, where it is said what it is for.
 */

type Tab = 'wheels' | 'tyres' | 'depth' | 'photo' | 'measure';
const TAB_LABEL: Record<Tab, string> = {
  wheels: 'Wheels',
  tyres: 'Tyres',
  depth: 'Depth',
  photo: 'Photo',
  measure: 'Measure',
};

type WheelName = 'rear' | 'front';
const WHEEL_LABEL: Record<WheelName, string> = { rear: 'Rear rim', front: 'Front rim' };

/** What the wheels can be narrowed down to: all of them, a use, or a maker by name. */
const EVERY_ONE = 'All';
const FOR_USE = { Road: 'road', Gravel: 'gravel' } as const;
const isFor = (filter: string, set: Wheelset): boolean =>
  filter === EVERY_ONE ||
  filter === set.maker ||
  (filter in FOR_USE && [FOR_USE[filter as keyof typeof FOR_USE], 'both'].includes(set.use));

const NOT_NAMED = 'not-named';
const BIKE_CHOICES = [
  { id: NOT_NAMED, over: 'Bike', name: 'Not named' },
  ...BIKES.map((b) => ({ id: b.id, over: b.maker, name: b.name })),
];
const TYRES = [0, 25, 28, 30, 32, 35, 38, 40, 45, 50, 55] as const;
/** The widest tyre a frame that is not listed might be sold as taking. */
const WIDEST = [0, 28, 30, 32, 34, 35, 38, 40, 45, 50, 55] as const;

/** What each ruler means, in a sentence for the rider. */
const BY: Record<RulerName, string> = {
  'rim edge': 'Scale read from the line where tyre meets rim: 317 mm from the hub on a 700c wheel.',
  wheelbase: 'Scale set from the maker’s wheelbase for the bike and size you named.',
  'tyre size': 'Scale worked out from your tyre size. Tyres vary: allow a few millimetres.',
  'typical tyre': 'Scale guessed from a typical 30 mm tyre. Naming your bike or tyre tightens it.',
};

/** How far the tracing of the bike in front of its wheels has got. */
type Tracing = { state: 'idle' | 'done' | 'failed' } | { state: 'working'; share: number };

/** A photo to open, with what was worked out about it beforehand, if anything was. */
interface Opening {
  photo: WorkingPhoto;
  study?: BikeStudy;
}

/** A sample photo, with what is known about the bike in it. */
async function sampleOf(sample: Sample): Promise<Opening> {
  const saved: Promise<SavedStudy | null> = sample.study
    ? fetch(sampleUrl(sample.study)).then(
        (answer) => (answer.ok ? (answer.json() as Promise<SavedStudy>) : null),
        () => null,
      )
    : Promise.resolve(null);
  const [photo, study] = await Promise.all([photoFrom(sampleUrl(sample.image), sample.label), saved]);
  return {
    photo: { ...photo, known: { bike: sample.bike, size: sample.size, tyreMm: sample.tyreMm } },
    // a study fits only the photo it was made of, at the size it was made at
    study: study && study.W === photo.W && study.H === photo.H ? unpackStudy(study) : undefined,
  };
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export function TryOn() {
  const [photo, setPhoto] = useState<WorkingPhoto | null>(null);
  const [status, setStatus] = useState<'opening' | 'reading' | 'closer' | 'ready' | 'lost' | 'failed'>(
    'opening',
  );
  /** How far a second, closer look for the wheels has got. */
  const [looked, setLooked] = useState(0);
  const [reading, setReading] = useState<BikeReading | null>(null);
  const [study, setStudy] = useState<BikeStudy | null>(null);
  const [tracing, setTracing] = useState<Tracing>({ state: 'idle' });
  const [layers, setLayers] = useState<ReadyWheels | null>(null);
  const work = useRef<BikeWork | null>(null);
  /** Counts photos opened, so that work on an earlier one is dropped when it comes back. */
  const turn = useRef(0);
  /** Whether the frame has to be traced: for makers' wheels at once, and for tyres when they are looked at. */
  const tracesFor = useRef(false);
  const [taps, setTaps] = useState<{ x: number; y: number }[]>([]);
  const [tapping, setTapping] = useState(false);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [choices, setChoices] = useState<WheelChoice[]>([]);

  const [wheelId, setWheelId] = useState<string>(YOURS);
  const [filter, setFilter] = useState<string>(EVERY_ONE);
  const [pictures, setPictures] = useState<{ id: string; rear: ReadyPicture; front: ReadyPicture } | null>(
    null,
  );
  const [depth, setDepth] = useState<Record<WheelName, number | null>>({ rear: null, front: null });
  const [which, setWhich] = useState<WheelName>('rear');
  const [together, setTogether] = useState(true);
  /** What is picked on the Tyres tab. */
  const [tyre, setTyre] = useState<TyreChoice>(AS_IT_IS);

  const [bikeId, setBikeId] = useState<string>(NOT_NAMED);
  const [sizeId, setSizeId] = useState<string | null>(null);
  /** The tyres on the bike in the photo, and the widest its frame is sold as taking: 0 where the rider has not said. */
  const [tyreMm, setTyreMm] = useState(0);
  const [widestMm, setWidestMm] = useState(0);
  const [naming, setNaming] = useState(false);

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

  /** Works out what stands in front of the wheels, which another wheel has to go in behind. */
  const trace = (first: BikeReading, known: WorkingPhoto['known']) => {
    const helper = work.current;
    const mine = turn.current;
    if (!helper) return;
    setTracing({ state: 'working', share: 0 });
    const named = BIKES.find((b) => b.id === known?.bike)?.sizes.find((s) => s.id === known?.size);
    helper
      .study(
        first,
        { tyreMm: known?.tyreMm || undefined, wheelbaseMm: named?.wheelbaseMm.value },
        (share) => {
          if (turn.current === mine) setTracing({ state: 'working', share });
        },
      )
      .then((done) => {
        if (turn.current !== mine) return;
        setReading(done.bike);
        setStudy(done);
        setTracing({ state: 'done' });
      })
      .catch((why: unknown) => {
        if (turn.current === mine && !(why instanceof Overtaken)) setTracing({ state: 'failed' });
      });
  };

  /** Takes a photo in: shows it at once, then reads it, then traces the bike in it. */
  const take = async (wait: Promise<Opening> | Opening) => {
    const mine = ++turn.current;
    const live = () => turn.current === mine;
    setStatus((s) => (s === 'opening' ? s : 'reading'));
    let next: Opening;
    try {
      next = await wait;
    } catch {
      if (live()) setStatus('failed');
      return;
    }
    if (!live()) return;
    const known = next.photo.known;
    setPhoto(next.photo);
    setReading(next.study?.bike ?? null);
    setStudy(next.study ?? null);
    setTracing({ state: next.study ? 'done' : 'idle' });
    setLayers(null);
    setTaps([]);
    setTapping(false);
    setDepth({ rear: null, front: null });
    setBikeId(known?.bike ?? NOT_NAMED);
    setSizeId(known?.size ?? null);
    setTyreMm(known?.tyreMm ?? 0);
    setWidestMm(0);
    setTyre(AS_IT_IS);
    setWhole(false);
    const helper = (work.current ??= new BikeWork());
    if (next.study) {
      setStatus('ready');
      showFound();
      helper.open(next.photo, false).catch(() => undefined);
      return;
    }
    setStatus('reading');
    let found: BikeReading | null;
    try {
      found = await helper.open(next.photo);
    } catch (why) {
      if (why instanceof Overtaken || !live()) return;
      // no worker to be had: read it here, and let the screen wait
      const p = next.photo;
      const finer = p.finer && { W: p.finer.W, H: p.finer.H, px: p.finer.pixels.data };
      found = read(greyOf({ W: p.W, H: p.H, px: p.pixels.data }, finer));
    }
    if (!live()) return;
    if (!found) {
      // Not a bike seen from the side. Look again, slower: a photo from an angle takes more finding.
      setLooked(0);
      setStatus('closer');
      try {
        found = await helper.closer((share) => {
          if (live()) setLooked(share);
        });
      } catch (why) {
        if (why instanceof Overtaken) return;
        found = null; // the model could not be fetched or run: the rider can still point the wheels out
      }
      if (!live()) return;
    }
    setReading(found);
    setStatus(found ? 'ready' : 'lost');
    if (!found) return;
    showFound();
    if (tracesFor.current) trace(found, known);
  };

  // On opening: a bike already there to try wheels on. A rider's own photo, where this build
  // carries one; the drawn bike where it does not.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void Promise.all([loadSamples(), loadWheels()]).then(([list, wheels]) => {
      setSamples(list);
      setChoices(wheels);
      tracesFor.current = wheels.length > 0;
      if (!wheels.length) setTab('depth');
      void take(list[0] ? sampleOf(list[0]) : { photo: drawnSample() });
    });
  });
  useEffect(
    () => () => {
      work.current?.close();
      work.current = null;
    },
    [],
  );

  const bike = BIKES.find((b) => b.id === bikeId) ?? null;
  const size = bike?.sizes.find((s) => s.id === sizeId) ?? null;
  const chart = size?.wheelbaseMm.value;
  const measure = useMemo(() => {
    if (!reading) return null;
    const named = BIKES.find((b) => b.id === bikeId)?.sizes.find((s) => s.id === sizeId);
    return measureBike(reading, { tyreMm: tyreMm || undefined, wheelbaseMm: named?.wheelbaseMm.value });
  }, [reading, tyreMm, bikeId, sizeId]);

  // Which wheel is the rear: the left one in the usual drive-side photo.
  const facesLeft = study?.facesLeft ?? false;
  const sideOf = (name: WheelName) =>
    ((name === 'rear') !== facesLeft ? 'left' : 'right') as 'left' | 'right';
  const asRead = (name: WheelName) => (measure ? measure[sideOf(name)].rimDepthMm : 0);

  // The old rims and spokes taken out, ready for another wheel: again whenever the scale changes.
  useEffect(() => {
    if (!study || !measure || !work.current) return;
    let live = true;
    work.current
      .ready(study, measure)
      .then((done) => {
        if (live) setLayers(done);
      })
      .catch((why: unknown) => {
        if (live && !(why instanceof Overtaken)) setTracing({ state: 'failed' });
      });
    return () => {
      live = false;
    };
  }, [study, measure]);

  const chosen = choices.find((c) => c.set.id === wheelId) ?? null;
  // The chosen wheel's own pictures.
  useEffect(() => {
    if (!chosen) return;
    let live = true;
    Promise.all([wheelPicture(chosen.photos.rear), wheelPicture(chosen.photos.front)])
      .then(([rear, front]) => {
        if (live) setPictures({ id: chosen.set.id, rear, front });
      })
      .catch(() => {
        if (live) say('That wheel’s picture could not be fetched. Check the connection and pick it again.');
      });
    return () => {
      live = false;
    };
  }, [chosen]);

  /** The wheel whose pictures are here: the one chosen, or the last one until those come. */
  const arrived = chosen && pictures ? (choices.find((c) => c.set.id === pictures.id)?.set ?? null) : null;
  /** That wheel, as the photo view needs it: once the bare wheels to put it on are there too. */
  const fitted = useMemo((): Fitted[] | null => {
    if (!arrived || !pictures || !layers || !measure) return null;
    return (['rear', 'front'] as const).map((name) => {
      const side = (name === 'rear') !== facesLeft ? 'left' : 'right';
      const deep = arrived[name].depthMm.value;
      return {
        layer: layers[name].swap,
        picture: pictures[name],
        inner: innerRadius(measure[side], deep),
      };
    });
  }, [arrived, layers, measure, pictures, facesLeft]);

  /** The tyres on the bike in the photo: as the rider gave them, or as they were read. */
  const stands = measure?.left.tyreStandsMm;
  const onlyWider = measure?.angled ?? false;
  const ownTyre = useMemo((): OwnTyre | null => {
    if (tyreMm) return { mm: tyreMm, given: true, onlyWider };
    return stands ? { mm: tyreWidthMm(stands), given: false, onlyWider } : null;
  }, [tyreMm, stands, onlyWider]);
  /** The tyres to draw. They go with the wheel that is drawn, which may still be the last one. */
  const retyred = useMemo((): Retyred[] | null => {
    if (!layers || !measure || !ownTyre) return null;
    const { mm, tread } = shownOn(fitted && arrived, ownTyre, tyre);
    if (mm === null && tread === 'own' && tyre.wall === 'own') return null;
    return (['rear', 'front'] as const).flatMap((name) => {
      const layer = layers[name].tyre;
      if (!layer) return [];
      const now = measure[(name === 'rear') !== facesLeft ? 'left' : 'right'].tyreStandsMm;
      const more = mm === null || now === null ? 0 : tyreStandsMm(mm) - now;
      const tall = layer.tall + more * layer.pxPerMm;
      return [{ layer, look: { tall, tread, wall: tyre.wall, ownRim: !fitted } }];
    });
  }, [layers, measure, ownTyre, fitted, arrived, tyre, facesLeft]);

  const own = useMemo(
    () =>
      reading && measure
        ? [rimWheel(reading.left, measure.left), rimWheel(reading.right, measure.right)]
        : [],
    [reading, measure],
  );
  const fronts = useMemo(
    () =>
      study
        ? study.facesLeft
          ? [study.front.front, study.front.rear]
          : [study.front.rear, study.front.front]
        : null,
    [study],
  );
  const inner = useMemo(() => {
    if (!reading || !measure) return [];
    return (['left', 'right'] as const).map((side) => {
      const name: WheelName = (side === 'left') !== facesLeft ? 'rear' : 'front';
      const mm = depth[name];
      return mm === null ? reading[side].inner.r : innerRadius(measure[side], mm);
    });
  }, [reading, measure, depth, facesLeft]);
  const frame = useMemo(
    () => (photo && reading && !whole ? bikeBox(photo, reading) : null),
    [photo, reading, whole],
  );
  /** The Measure tab is about the wheels in the photo, so it shows the photo as it was taken. */
  const asTaken = held || tab === 'measure';
  const rings = useMemo(
    () =>
      reading && measure && !held && (showRings || flash || tab === 'measure') ? { reading, measure } : null,
    [reading, measure, held, showRings, flash, tab],
  );

  const set = chosen?.set ?? null;
  const shown = (name: WheelName) =>
    set ? set[name].depthMm.value : (depth[name] ?? Math.round(asRead(name)));
  const reshaped = !set && (depth.rear !== null || depth.front !== null);
  const changed = reshaped || fitted !== null || retyred !== null;
  const gravel = bike?.family === 'gravel' || set?.use === 'gravel';
  /** The tyres on the wheel that is picked, what is said of them, and the frame's widest. */
  const tyreOn = ownTyre && shownOn(set, ownTyre, tyre);
  const tyresNow = tyreOn && tyreWords(tyreOn.mm, tyre);
  const widest = bike?.tyreMaxMm.value ?? (widestMm || undefined);
  const report = reportOf({
    set,
    bike,
    own: ownTyre ?? { mm: 0, given: false },
    pick: ownTyre ? tyre.width : 'own',
    widestMm: widest,
  });

  const setRim = (mm: number) => {
    setWheelId(YOURS);
    setDepth((was) => {
      const next = { ...was, [which]: mm };
      if (together) {
        // the other rim moves by the same amount, which keeps a staggered pair staggered
        const other: WheelName = which === 'rear' ? 'front' : 'rear';
        const moved = mm - Math.round(asRead(which));
        next[other] = Math.min(DEPTH_MAX, Math.max(DEPTH_MIN, Math.round(asRead(other)) + moved));
      }
      return next;
    });
  };

  const pickWheel = (id: string) => {
    setWheelId(id);
    setDepth({ rear: null, front: null });
    const next = choices.find((c) => c.set.id === id)?.set ?? null;
    setTyre((was) => carriedOver(was, next, ownTyre));
  };

  /** Shows a tab. Tyres go in behind the frame, so the first look at them has it traced. */
  const openTab = (id: Tab) => {
    setTab(id);
    if (id !== 'tyres') return;
    tracesFor.current = true;
    if (reading && status === 'ready' && tracing.state === 'idle') traceAgain();
  };

  const traceAgain = () => reading && trace(reading, { bike: bikeId, size: sizeId ?? undefined, tyreMm });

  const pickBike = (id: string) => {
    setBikeId(id);
    const next = BIKES.find((b) => b.id === id);
    if (!next) {
      setSizeId(null);
      return;
    }
    // The size whose chart wheelbase is nearest what the photo reads: a first guess to correct. A photo
    // from an angle says nothing about the wheelbase, so there the guess is a middling size.
    const blind = reading && measureBike(reading, { tyreMm: tyreMm || undefined });
    const nearest =
      blind && !blind.angled
        ? next.sizes.reduce((p, q) =>
            Math.abs(q.wheelbaseMm.value - blind.wheelbaseMm) <
            Math.abs(p.wheelbaseMm.value - blind.wheelbaseMm)
              ? q
              : p,
          )
        : next.sizes[next.sizes.length >> 1];
    setSizeId(nearest.id);
  };

  const tapped = async (x: number, y: number) => {
    const helper = work.current;
    if (!photo || !helper) return;
    const next = [...taps, { x, y }];
    if (next.length < 2) {
      setTaps(next);
      return;
    }
    setTaps([]);
    const mine = turn.current;
    const before = status;
    setLooked(0);
    setStatus('closer');
    const found = await helper
      .closer((share) => {
        if (turn.current === mine) setLooked(share);
      }, next)
      .catch(() => null);
    if (turn.current !== mine) return;
    if (!found) {
      setStatus(before);
      say('No wheel could be made out there. Tap the middle of each wheel, one after the other.');
      return;
    }
    setReading(found);
    setStudy(null);
    setLayers(null);
    setStatus('ready');
    setTapping(false);
    setDepth({ rear: null, front: null });
    showFound();
    if (tracesFor.current) trace(found, { bike: bikeId, size: sizeId ?? undefined, tyreMm });
  };

  const askTaps = status === 'lost' || (tapping && status !== 'closer');
  // A ring followed under half-way round a wheel is a reading to hold loosely.
  const faint = reading ? Math.min(reading.left.inner.support, reading.right.inner.support) < 0.5 : false;
  const tilt = measure ? Math.round(measure.tiltDeg) : 0;
  const caution = measure?.angled
    ? ', so each wheel is measured on its own: allow up to 10 mm on a rim’s depth.'
    : tilt >= 25 && faint
      ? ', and a rim’s edge was hard to follow: allow several millimetres.'
      : tilt >= 25
        ? ': the readings are less sure.'
        : faint
          ? ', and a rim’s edge was hard to follow: allow several millimetres.'
          : '.';

  const uses = Object.keys(FOR_USE).filter((use) => choices.some((c) => isFor(use, c.set)));
  const filters = [EVERY_ONE, ...(uses.length > 1 ? uses : []), ...new Set(choices.map((c) => c.set.maker))];
  const offered = choices.filter((c) => isFor(filter, c.set));
  /** Real wheels nearest the depth on the ruler: somewhere to go once a depth is liked. */
  const near = choices
    .map((c) => ({
      c,
      off:
        Math.abs(c.set.rear.depthMm.value - shown('rear')) +
        Math.abs(c.set.front.depthMm.value - shown('front')),
    }))
    .sort((p, q) => p.off - q.off)
    .slice(0, 3)
    .map(({ c }) => c.set);

  /** What is picked and not in the picture yet: a wheel, or tyres by themselves. */
  const missing = set ? !(fitted && arrived === set) && 'wheel' : tyresNow && !layers && 'tyres';
  const behind =
    missing === 'wheel'
      ? ', so the wheel goes in behind it'
      : missing
        ? ', so the tyres go in behind it'
        : '';
  const waiting =
    tracing.state === 'working'
      ? `Tracing your frame${behind} · ${Math.round(tracing.share * 100)}%`
      : missing && tracing.state !== 'failed'
        ? `Fitting the ${set ? set.name : 'tyres'}`
        : null;
  const onNow = set ? `${set.maker} ${set.name}` : reshaped ? 'Your rims, redrawn' : 'Your own wheels';
  const tabs: Tab[] = [
    ...(choices.length ? (['wheels'] as const) : []),
    'tyres',
    'depth',
    'photo',
    'measure',
  ];
  const noTrace = tracing.state === 'failed' && (
    <p className="report flag" data-testid="no-trace">
      Your frame could not be traced on this device, so nothing can go in behind it.{' '}
      <button type="button" className="link" onClick={traceAgain}>
        Try again
      </button>
    </p>
  );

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
            if (file) void take(photoFromFile(file).then((p) => ({ photo: p })));
          }}
        />
      </header>

      <div className="hud">
        <p className="hud-note" data-testid="summary">
          <b data-testid="on-now">{onNow}</b>
          {measure && (
            <>
              {' '}
              · <span data-testid="depths">{both(shown('rear'), shown('front'))}</span> mm deep
            </>
          )}
          {tyresNow && (
            <>
              {' '}
              ·{' '}
              <span className="whole-words" data-testid="tyres-now">
                {tyresNow}
              </span>
            </>
          )}
        </p>
      </div>

      <div className="photo-stage-wrap">
        {photo && (
          <PhotoView
            photo={photo}
            fitted={fitted}
            wheels={own}
            fronts={fronts}
            inner={inner}
            tyres={retyred}
            original={asTaken}
            rings={rings}
            frame={frame}
            taps={taps}
            onTap={askTaps ? (x, y) => void tapped(x, y) : undefined}
            onHold={setHeld}
            label={
              measure
                ? `${photo.label}. ${onNow}: rear rim ${shown('rear')} millimetres deep, front rim ${shown('front')}${tyresNow ? `, ${tyresNow}` : ''}.`
                : photo.label
            }
          />
        )}
        {asTaken && changed && <p className="badge">As photographed</p>}
        {reading && (
          <button
            type="button"
            className="pill small whole"
            aria-pressed={whole}
            onClick={() => setWhole((v) => !v)}
          >
            Whole photo
          </button>
        )}
        {changed && status === 'ready' && tab !== 'measure' && (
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
        {status === 'closer' && (
          <p className="stage-note" role="status" data-testid="closer">
            Looking closer for the wheels · {Math.round(looked * 100)}%
          </p>
        )}
        {status === 'ready' && !askTaps && waiting && (
          <p className="stage-note low" role="status" data-testid="waiting">
            {waiting}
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
          {tab === 'wheels' && (
            <>
              <Segmented label="Kind of wheel" options={filters} value={filter} onChange={setFilter} />
              <WheelStrip
                choices={offered}
                value={wheelId}
                tagOf={(one) => ownTyre && tagOf(one, ownTyre, widest)}
                onChange={pickWheel}
              />
              {noTrace ||
                (set ? (
                  <WheelFacts
                    set={set}
                    yours={
                      measure && { rear: Math.round(asRead('rear')), front: Math.round(asRead('front')) }
                    }
                    overLimit={
                      !gravel && Math.max(set.rear.depthMm.value, set.front.depthMm.value) > UCI_LIMIT
                    }
                    report={report}
                    onName={() => setNaming(true)}
                  />
                ) : (
                  <p className="fine" data-testid="wheels-note">
                    Pick a wheel to see it on this bike: the maker’s own picture of it, at its published
                    depth, behind the frame.
                  </p>
                ))}
            </>
          )}

          {tab === 'tyres' &&
            (noTrace ||
              (ownTyre && tyreOn && !(layers && !layers.rear.tyre && !layers.front.tyre) ? (
                <TyrePanel
                  own={ownTyre}
                  drawn={tyreOn.mm}
                  choice={tyre}
                  tread={tyreOn.tread}
                  walls={wallsFor([layers?.rear.tyre, layers?.front.tyre], tyre.wall)}
                  rimMm={
                    set?.rear.externalMm &&
                    set.front.externalMm &&
                    Math.max(set.rear.externalMm.value, set.front.externalMm.value)
                  }
                  widestMm={widest}
                  report={report}
                  onChange={(next) => setTyre((was) => ({ ...was, ...next }))}
                  onName={() => setNaming(true)}
                />
              ) : (
                <p className="fine" data-testid="no-tyres">
                  {measure
                    ? 'The edge of your tyres could not be made out in this photo, so others cannot be drawn in their place.'
                    : 'The photo has not been read yet.'}
                </p>
              )))}

          {tab === 'depth' && (
            <>
              <div className="readouts">
                {(['rear', 'front'] as const).map((name) => {
                  const now = depth[name] ?? Math.round(asRead(name));
                  const diff = now - Math.round(asRead(name));
                  return (
                    <Readout
                      key={name}
                      label={WHEEL_LABEL[name]}
                      value={measure ? now : '–'}
                      unit="mm"
                      testId={`depth-${name}`}
                      pressed={measure ? which === name : undefined}
                      onPress={measure ? () => setWhich(name) : undefined}
                      note={
                        !measure ? (
                          'not read yet'
                        ) : bike?.family !== 'gravel' && now > UCI_LIMIT ? (
                          <em>Over UCI road limit</em>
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
                {measure && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={together}
                      onChange={(e) => setTogether(e.target.checked)}
                    />
                    <span>Both</span>
                  </label>
                )}
              </div>
              {measure && (
                <Ruler
                  label={`${WHEEL_LABEL[which]} depth`}
                  min={DEPTH_MIN}
                  max={DEPTH_MAX}
                  step={1}
                  tickEvery={5}
                  numberEvery={10}
                  value={depth[which] ?? Math.round(asRead(which))}
                  onChange={setRim}
                  mark={bike?.family === 'gravel' ? undefined : { value: UCI_LIMIT, label: 'UCI' }}
                />
              )}
              {reshaped && near.length > 0 ? (
                <div className="near" role="group" aria-label="Real wheels near this depth">
                  <span className="row-label">Near it</span>
                  {near.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      className="pill small"
                      onClick={() => {
                        setFilter(EVERY_ONE);
                        pickWheel(w.id);
                        setTab('wheels');
                      }}
                    >
                      {w.maker} {w.name}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="fine" data-testid="depth-note">
                  Your own rims, drawn deeper or shallower to scale. Drag to find a depth you like
                  {choices.length ? ', then see the real wheels near it.' : '.'}
                </p>
              )}
            </>
          )}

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
                    if (next) void take(sampleOf(next));
                  }}
                />
              )}
              <button type="button" className="pill wide" onClick={() => picker.current?.click()}>
                Take or choose a photo
              </button>
              <p className="fine" data-testid="photo-tips">
                What works best: the drive side, with both wheels in the picture. Square-on measures truest;
                from an angle works too.
              </p>
              <p className="fine" data-testid="photo-note">
                Your photo stays on this device. Nothing is sent anywhere.{' '}
                <a className="link" href="#showroom">
                  3D showroom
                </a>
              </p>
            </>
          )}

          {tab === 'measure' && (
            <>
              <div className="readouts compact">
                <Readout
                  label="Wheelbase"
                  value={measure && !measure.angled ? Math.round(measure.wheelbaseMm) : '–'}
                  unit="mm"
                  testId="wheelbase"
                  note={measure?.angled ? 'angled photo' : chart ? `chart ${chart}` : 'read'}
                />
                <Readout
                  label="Your rear rim"
                  value={measure ? Math.round(asRead('rear')) : '–'}
                  unit="mm"
                  testId="read-rear"
                  note="read"
                />
                <Readout
                  label="Your front rim"
                  value={measure ? Math.round(asRead('front')) : '–'}
                  unit="mm"
                  testId="read-front"
                  note="read"
                />
              </div>
              <p className="fine" data-testid="ruler-note">
                {measure ? (
                  <>
                    {BY[measure[sideOf('rear')].ruler]} Taken from about{' '}
                    <span data-testid="tilt">{tilt}°</span> to one side{caution}
                  </>
                ) : (
                  'The photo has not been read yet.'
                )}
              </p>
              <div className="row wraps" role="group" aria-label="The measuring">
                <button
                  type="button"
                  className="pill small"
                  aria-pressed={showRings}
                  onClick={() => setShowRings((v) => !v)}
                >
                  Keep rings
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
                  Tap wheels
                </button>
                <button type="button" className="pill small" onClick={() => setNaming(true)}>
                  {bike ? `${bike.name} ${size?.id ?? ''}` : 'Name my bike'}
                </button>
              </div>
            </>
          )}
        </div>

        <nav className="tabs" aria-label="Part families">
          {tabs.map((id) => (
            <button
              key={id}
              type="button"
              className="tab"
              aria-current={tab === id ? 'true' : undefined}
              onClick={() => openTab(id)}
            >
              {TAB_LABEL[id]}
            </button>
          ))}
        </nav>
      </section>

      <Sheet title="Name your bike" open={naming} onClose={() => setNaming(false)}>
        <p>
          Optional. Its maker’s wheelbase steadies the scale, and its widest tyre is set beside the wheels you
          try. Your tyre size says which wheels need another.
        </p>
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
            format={(mm) => (mm ? `${mm} mm` : 'Not sure')}
          />
        </Row>
        {!bike && (
          <Row label="Widest">
            <Segmented
              label="Widest tyre the frame is sold as taking"
              options={WIDEST}
              value={widestMm as (typeof WIDEST)[number]}
              onChange={setWidestMm}
              format={(mm) => (mm ? `${mm} mm` : 'Not sure')}
            />
          </Row>
        )}
        <p data-testid="bike-note">
          {measure?.angled
            ? 'From this angle a photo cannot say how far apart the hubs are, so your bike’s wheelbase is not used.'
            : bike && size && measure
              ? `${bike.maker} publishes ${size.wheelbaseMm.value} mm between the hubs of a size ${size.id}. Your photo reads ${Math.round(measure.wheelbaseMm)} mm.`
              : measure
                ? `Your photo reads ${Math.round(measure.wheelbaseMm)} mm between the hubs.`
                : 'The photo has not been read yet.'}
          {bike
            ? ` ${bike.maker} lists ${bike.tyreMaxMm.value} mm as its widest tyre.`
            : ' If your bike is not listed, give the widest tyre its maker lists for the frame.'}
        </p>
      </Sheet>

      <p className="notice" role="status" hidden={!notice}>
        {notice?.text}
      </p>
    </div>
  );
}
