import { useEffect, useMemo, useRef, useState } from 'react';
import { BIKES, type Bike } from '@fitting-room/catalogue';
import {
  measureBike,
  tyreWidthMm,
  type BikeMeasure,
  type BikeReading,
  type BikeStudy,
} from '@fitting-room/core';
import { isOwn, keepPhoto, keptPhoto, note, notes, notesOn, opening, remembered } from '../room/memory.ts';
import { sideOf, type Bare } from './fit.ts';
import {
  drawnSample,
  loadSamples,
  photoFrom,
  sampleUrl,
  type Known,
  type Sample,
  type WorkingPhoto,
} from './photo.ts';
import { loadWheels, type WheelChoice } from './pictures.ts';
import { greyOf, read } from './reading.ts';
import { unpackStudy, type SavedStudy } from './study.ts';
import type { OwnTyre } from './tyres.ts';
import { BikeWork, Overtaken, type ReadyWheels } from './work.ts';

/*
 * The bike in the photo, for every screen that shows it: the photo taken in, read, traced, and its
 * old wheels taken out so that others can go in. It lives above the screens, so that going from one
 * to another does not start any of that again.
 */

/** How long the first bike waits for what an earlier visit left, where that is not kept in the browser. */
const MEMORY_MS = 2500;

/** How far the reading of a photo has got. */
export type Status = 'opening' | 'reading' | 'closer' | 'ready' | 'lost' | 'failed';

/** How far the tracing of the bike in front of its wheels has got. */
export type Tracing = { state: 'idle' | 'done' | 'failed' } | { state: 'working'; share: number };

/** A photo to open, with what was worked out about it beforehand, if anything was. */
export interface Opening {
  /** What this bike's answers are kept under: a sample by its picture's name, or one of the rider's own. */
  key: string;
  photo: WorkingPhoto;
  study?: BikeStudy;
  known?: Known;
  /** The rider's own bike this one is opened in place of. */
  insteadOf?: Left;
}

/** One of the rider's own that was open last and is not opened: its photo is gone, or was left half done. */
export interface Left {
  key: string;
  here: boolean;
}

/** Which bike a sample is of, which is known before its photo is here. */
const named = ({ image, bike, size, tyreMm, wheels }: Sample): Pick<Opening, 'key' | 'known'> => ({
  key: image,
  known: { bike, size, tyreMm, wheels },
});

/** What is known of a bike: a sample is the one it came as, and one of the rider's own what they said it is. */
const knownOf = ({ key, known }: { key: string | null; known?: Known }): Known => ({
  ...known,
  ...(isOwn(key) && notesOn(key).known),
});

/** A sample photo, with what is known about the bike in it. */
export async function sampleOf(sample: Sample): Promise<Opening> {
  const saved: Promise<SavedStudy | null> = sample.study
    ? fetch(sampleUrl(sample.study)).then(
        (answer) => (answer.ok ? (answer.json() as Promise<SavedStudy>) : null),
        () => null,
      )
    : Promise.resolve(null);
  const [photo, study] = await Promise.all([photoFrom(sampleUrl(sample.image), sample.label), saved]);
  return {
    ...named(sample),
    photo,
    // a study fits only the photo it was made of, at the size it was made at
    study: study && study.W === photo.W && study.H === photo.H ? unpackStudy(study) : undefined,
  };
}

/** One of the rider's own photos, as it was kept on this device, or null where it no longer is. */
export async function ownOf(key: string): Promise<Opening | null> {
  const kept = await keptPhoto(key);
  return kept && { key, ...kept };
}

/**
 * The bike to open on: the one that was open last, or else a sample, or the drawn bike where there is none.
 * A photo of the rider's that was not done with is not gone on with unasked: if it was too much for the
 * device, it would be again.
 *
 * @param expect told which it is before its photo is here
 */
async function firstOf(
  samples: readonly Sample[],
  expect: (next: Pick<Opening, 'key' | 'known'>) => void,
): Promise<Opening> {
  const { last } = notes();
  const theirs = last && isOwn(last) ? last : undefined;
  if (theirs) expect({ key: theirs });
  const own = theirs ? await ownOf(theirs) : null;
  if (own?.study) return own;
  const sample = samples.find((s) => s.image === last) ?? samples[0];
  if (sample) expect(named(sample));
  const first = sample ? await sampleOf(sample) : { key: 'drawn', photo: drawnSample() };
  return { ...first, insteadOf: theirs ? { key: theirs, here: own !== null } : undefined };
}

export type TheBike = ReturnType<typeof useBike>;

export function useBike() {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [choices, setChoices] = useState<WheelChoice[]>([]);
  /** Whether it is known yet which samples and wheels this build carries. */
  const [loaded, setLoaded] = useState(false);

  /** The bike that is open, or is about to be: from the start, the one that was open last. */
  const [key, setKey] = useState<string | null>(() => notes().last ?? null);
  const [photo, setPhoto] = useState<WorkingPhoto | null>(null);
  /** The rider's own bike that should have been open, where another is. */
  const [left, setLeft] = useState<Left | null>(null);
  const [status, setStatus] = useState<Status>('opening');
  /** How far a second, closer look for the wheels has got. */
  const [looked, setLooked] = useState(0);
  const [reading, setReading] = useState<BikeReading | null>(null);
  const [study, setStudy] = useState<BikeStudy | null>(null);
  const [tracing, setTracing] = useState<Tracing>({ state: 'idle' });
  const [layers, setLayers] = useState<ReadyWheels | null>(null);
  const [taps, setTaps] = useState<{ x: number; y: number }[]>([]);
  const [known, setKnown] = useState<Known>(() => knownOf({ key }));
  /** How many photos have been opened, and how often wheels were found in one: a screen starts afresh on either. */
  const [opened, setOpened] = useState(0);
  const [found, setFound] = useState(0);

  const work = useRef<BikeWork | null>(null);
  /** Counts what was asked to be opened, so that the last asked for wins. */
  const asked = useRef(0);
  /** Counts photos opened, so that work on an earlier one is dropped when it comes back. */
  const turn = useRef(0);
  /** Whether the frame has to be traced: for makers' wheels at once, and for tyres when they are looked at. */
  const tracesFor = useRef(false);

  /** Works out what stands in front of the wheels, which another wheel has to go in behind. */
  const trace = (from: BikeReading, about: Known, of: { key: string; photo: WorkingPhoto }) => {
    const helper = work.current;
    const mine = turn.current;
    if (!helper) return;
    setTracing({ state: 'working', share: 0 });
    const chart = BIKES.find((b) => b.id === about.bike)?.sizes.find((s) => s.id === about.size);
    helper
      .study(from, { tyreMm: about.tyreMm || undefined, wheelbaseMm: chart?.wheelbaseMm.value }, (share) => {
        if (turn.current === mine) setTracing({ state: 'working', share });
      })
      .then((done) => {
        if (turn.current !== mine) return;
        setReading(done.bike);
        setStudy(done);
        setTracing({ state: 'done' });
        // the rider's own is kept on this device, so that the next visit opens on it at once
        if (isOwn(of.key)) void keepPhoto(of.key, of.photo, done);
      })
      .catch((why: unknown) => {
        if (turn.current === mine && !(why instanceof Overtaken)) setTracing({ state: 'failed' });
      });
  };

  /**
   * Says which bike comes next before its photo is here, so that what is known of it can be on the screen
   * while that is fetched. The bike before it is put away.
   */
  const expect = (next: Pick<Opening, 'key' | 'known'>) => {
    ++turn.current;
    setKey(next.key);
    setKnown(knownOf(next));
    setPhoto(null);
    setReading(null);
    setStudy(null);
    setLayers(null);
    setTracing({ state: 'idle' });
    setTaps([]);
    setStatus('opening');
  };

  /**
   * Takes a photo in: shows it at once, then reads it, then traces the bike in it. Says whether it
   * could be opened: where it could not, the photo before it stays as it was.
   */
  const open = async (wait: Promise<Opening> | Opening): Promise<boolean> => {
    const ask = ++asked.current;
    let next: Opening;
    try {
      next = await wait;
    } catch {
      if (asked.current !== ask) return true;
      setStatus((s) => (s === 'opening' ? 'failed' : s));
      return false;
    }
    if (asked.current !== ask) return true;
    const mine = ++turn.current;
    const live = () => turn.current === mine;
    const about = knownOf(next);
    if (isOwn(next.key)) note(next.key, {});
    // a stand-in for the rider's own photo is not the bike they had open: that stays the one to come back to
    if (!next.insteadOf) opening(next.key);
    setLeft(next.insteadOf ?? null);
    setKey(next.key);
    setPhoto(next.photo);
    setKnown(about);
    setReading(next.study?.bike ?? null);
    setStudy(next.study ?? null);
    setTracing({ state: next.study ? 'done' : 'idle' });
    setLayers(null);
    setTaps([]);
    setOpened((n) => n + 1);
    const helper = (work.current ??= new BikeWork());
    if (next.study) {
      setStatus('ready');
      setFound((n) => n + 1);
      helper.open(next.photo, false).catch(() => undefined);
      return true;
    }
    setStatus('reading');
    // it takes a while, and a phone may close the page meanwhile: the photo is not lost with it
    if (isOwn(next.key)) void keepPhoto(next.key, next.photo);
    void (async () => {
      let bike: BikeReading | null;
      try {
        bike = await helper.open(next.photo);
      } catch (why) {
        if (why instanceof Overtaken || !live()) return;
        // no worker to be had: read it here, and let the screen wait
        const p = next.photo;
        const finer = p.finer && { W: p.finer.W, H: p.finer.H, px: p.finer.pixels.data };
        bike = read(greyOf({ W: p.W, H: p.H, px: p.pixels.data }, finer));
      }
      if (!live()) return;
      if (!bike) {
        // Not a bike seen from the side. Look again, slower: a photo from an angle takes more finding.
        setLooked(0);
        setStatus('closer');
        try {
          bike = await helper.closer((share) => {
            if (live()) setLooked(share);
          });
        } catch (why) {
          if (why instanceof Overtaken) return;
          bike = null; // the model could not be fetched or run: the rider can still point the wheels out
        }
        if (!live()) return;
      }
      setReading(bike);
      setStatus(bike ? 'ready' : 'lost');
      if (!bike) return;
      setFound((n) => n + 1);
      if (tracesFor.current) trace(bike, about, next);
    })();
    return true;
  };

  /**
   * The middle of a wheel, pointed out by the rider in photo pixels. Two of them and the wheels are
   * looked for there. Says whether nothing could be found.
   */
  const pointOut = async (x: number, y: number): Promise<'nothing' | null> => {
    const helper = work.current;
    if (!photo || !helper) return null;
    const next = [...taps, { x, y }];
    if (next.length < 2) {
      setTaps(next);
      return null;
    }
    setTaps([]);
    const mine = turn.current;
    const before = status;
    setLooked(0);
    setStatus('closer');
    const bike = await helper
      .closer((share) => {
        if (turn.current === mine) setLooked(share);
      }, next)
      .catch(() => null);
    if (turn.current !== mine) return null;
    if (!bike) {
      setStatus(before);
      return 'nothing';
    }
    setReading(bike);
    setStudy(null);
    setLayers(null);
    setStatus('ready');
    setFound((n) => n + 1);
    if (tracesFor.current && key) trace(bike, known, { key, photo });
    return null;
  };

  // On opening: a bike already there to try wheels on. A rider's own photo, where this build
  // carries one or this device keeps one; the drawn bike where there is neither.
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    const lists = Promise.all([loadSamples(), loadWheels()]).then(([list, wheels]) => {
      setSamples(list);
      setChoices(wheels);
      setLoaded(true);
      tracesFor.current = wheels.length > 0;
      // as far as this browser knows nobody has been here before, and then it opens on the first of them
      if (!notes().last && list[0]) expect(named(list[0]));
      return list;
    });
    void Promise.all([lists, remembered(MEMORY_MS)]).then(([list]) => open(firstOf(list, expect)));
  });
  useEffect(
    () => () => {
      work.current?.close();
      work.current = null;
    },
    [],
  );

  const bike: Bike | null = BIKES.find((b) => b.id === known.bike) ?? null;
  const size = bike?.sizes.find((s) => s.id === known.size) ?? null;
  const tyreMm = known.tyreMm ?? 0;
  const wheelbaseMm = size?.wheelbaseMm.value;
  const measure = useMemo(
    (): BikeMeasure | null => reading && measureBike(reading, { tyreMm: tyreMm || undefined, wheelbaseMm }),
    [reading, tyreMm, wheelbaseMm],
  );
  const facesLeft = study?.facesLeft ?? false;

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

  /** The bike with its old wheels out, once they are. */
  const bare = useMemo(
    (): Bare | null => (layers && measure ? { layers, measure, facesLeft } : null),
    [layers, measure, facesLeft],
  );

  /** The tyres on the bike in the photo: as the rider gave them, or as they were read. */
  const stands = measure?.left.tyreStandsMm;
  const onlyWider = measure?.angled ?? false;
  const ownTyre = useMemo((): OwnTyre | null => {
    if (tyreMm) return { mm: tyreMm, given: true, onlyWider };
    return stands ? { mm: tyreWidthMm(stands), given: false, onlyWider } : null;
  }, [tyreMm, stands, onlyWider]);

  /** Takes down what the rider says of the bike, and keeps it of their own. */
  const tell = (more: Partial<Known>) => {
    const next = { ...known, ...more };
    setKnown(next);
    if (isOwn(key)) note(key, { known: next });
  };

  /** Says which bike it is, or that it is not one that is listed. */
  const nameBike = (id: string | undefined) => {
    const next = BIKES.find((b) => b.id === id);
    if (!next) {
      tell({ bike: undefined, size: undefined });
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
    tell({ bike: next.id, size: nearest.id });
  };

  return {
    samples,
    choices,
    loaded,
    key,
    photo,
    status,
    looked,
    reading,
    study,
    tracing,
    layers,
    measure,
    facesLeft,
    bare,
    taps,
    opened,
    found,
    left,
    known,
    bike,
    size,
    ownTyre,
    /** The widest tyre the frame is sold as taking, as its maker lists it or the rider gives it. */
    widestMm: bike?.tyreMaxMm.value ?? (known.widestMm || undefined),
    /** How deep a rim was read to be, in millimetres. */
    asRead: (name: 'rear' | 'front') => (measure ? measure[sideOf(name, facesLeft)].rimDepthMm : 0),
    open,
    /** Opens a sample: what is known of it is there at once, and its photo as soon as it has come. */
    openSample: (sample: Sample) => {
      expect(named(sample));
      return open(sampleOf(sample));
    },
    /** Gets ready for a photo the rider is about to choose: finding one takes them less long than the model does. */
    warm: () => (work.current ??= new BikeWork()).warm(),
    pointOut,
    /** Forgets a first tap whose second never came. */
    clearTaps: () => setTaps([]),
    /** Traces the frame again, or for the first time where nothing needed it before. */
    traceNow: () => {
      tracesFor.current = true;
      if (reading && key && photo) trace(reading, known, { key, photo });
    },
    nameBike,
    tell,
  };
}
