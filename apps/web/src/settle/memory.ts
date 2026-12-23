import type { BikeStudy } from '@fitting-room/core';
import { photoFromFile, type Known, type WorkingPhoto } from '../tryon/photo.ts';
import { packStudy, unpackStudy, type SavedStudy } from '../tryon/study.ts';
import type { Round, Settled } from './questions.ts';

/*
 * What this device keeps between visits, so that the next one starts where the last one ended: the
 * bike, what was said of it, what was settled on it, and the rider's own photos with their tracing.
 *
 * All of it stays in the browser's own storage. Nothing here can send anything, and one button forgets
 * it. A browser that keeps nothing (a private window, say) still works: it remembers until it is closed.
 *
 * An iPhone drops what a page in another site's frame has kept as soon as the browser is closed. A site
 * that shows this page in a frame of its own can offer a place to keep the notes instead. The photos
 * and their tracing never go there.
 */

export interface BikeNotes {
  /** What the rider has said of the bike, over what was known of it beforehand. */
  known?: Known;
  /** The questions settled on it, the latest last. */
  settled: Settled[];
  /** The question on the go, and how many had been settled before it. */
  open?: { round: Round; before: number };
}

export interface Notes {
  v: 1;
  /** The bike that was open last. */
  last?: string;
  bikes: Record<string, BikeNotes>;
}

/** A place to keep the notes outside the browser, offered by whatever shows this page. */
export interface Keeper {
  read: () => Promise<string | null>;
  write: (text: string) => void;
}

declare global {
  interface Window {
    keeper?: Keeper;
  }
}

const PLACE = 'fitting-room';
const NOTHING: BikeNotes = { settled: [] };
/** The rider's own photos that are kept, the oldest going first. */
const OWN_KEPT = 4;

const OWN = 'own-';
export const isOwn = (key: string | null): key is string => key?.startsWith(OWN) ?? false;
/** A name to keep a new photo of the rider's under. The later the photo, the later the name in the alphabet. */
export const ownKey = (): string => OWN + Date.now().toString(36);
/** The day one of the rider's own photos was brought, in words. */
export const dayOf = (key: string): string =>
  new Date(parseInt(key.slice(OWN.length), 36)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });

const isBike = (one: unknown): one is BikeNotes => {
  const { settled, open } = (one ?? {}) as Partial<BikeNotes>;
  const asked = (round: unknown) => Array.isArray((round as Partial<Round> | undefined)?.duels);
  return Array.isArray(settled) && settled.every(asked) && (open === undefined || asked(open.round));
};

/** Reads notes back: whatever is not in the form this version writes is left behind, not guessed at. */
export function notesFrom(text: string | null): Notes {
  const blank: Notes = { v: 1, bikes: {} };
  if (!text) return blank;
  let read: Partial<Notes>;
  try {
    read = JSON.parse(text) as Partial<Notes>;
  } catch {
    return blank;
  }
  if (read?.v !== 1 || typeof read.bikes !== 'object' || read.bikes === null) return blank;
  const bikes = Object.entries(read.bikes).flatMap(([key, one]): [string, BikeNotes][] => {
    if (!isBike(one)) return [];
    // a question that had been answered is over: the next visit has the next one
    const over = one.open !== undefined && one.open.before < one.settled.length;
    return [[key, over ? { ...one, open: undefined } : one]];
  });
  return {
    v: 1,
    last: typeof read.last === 'string' ? read.last : undefined,
    bikes: Object.fromEntries(bikes),
  };
}

/** The rider's own photos there are too many of, the oldest first. */
export const surplus = ({ bikes }: Notes): string[] =>
  Object.keys(bikes).filter(isOwn).sort().slice(0, -OWN_KEPT);

function recall(): Notes {
  try {
    return notesFrom(window.localStorage.getItem(PLACE));
  } catch {
    return notesFrom(null);
  }
}

let now: Notes | null = null;
const listening = new Set<() => void>();

/** The notes as they are now. */
export const notes = (): Notes => (now ??= recall());
export const notesOn = (key: string | null): BikeNotes => (key && notes().bikes[key]) || NOTHING;
export function follow(tell: () => void): () => void {
  listening.add(tell);
  return () => void listening.delete(tell);
}

const any = ({ bikes }: Notes): boolean => Object.keys(bikes).length > 0;
/** Whether what is kept elsewhere has been read. Until it has, nothing goes there, so that nothing there is lost. */
let heard = false;

function change(next: Notes) {
  const worth = any(next) || any(notes());
  now = next;
  const text = JSON.stringify(next);
  try {
    window.localStorage.setItem(PLACE, text);
  } catch {
    // nothing is kept here: it is remembered until the page is closed
  }
  if (heard && worth) window.keeper?.write(text);
  for (const tell of listening) tell();
}

/**
 * Two sets of notes on a bike as one: what either has settled, and the question on the go here, which
 * a rider may be in the middle of.
 */
function both(here: BikeNotes, there: BikeNotes): BikeNotes {
  const had = there.settled.map((one) => JSON.stringify(one));
  const settled = [...there.settled, ...here.settled.filter((one) => !had.includes(JSON.stringify(one)))];
  const since = here.settled.length - (here.open?.before ?? 0);
  return {
    known: here.known ? { ...there.known, ...here.known } : there.known,
    settled,
    open: here.open
      ? { ...here.open, before: settled.length - since }
      : settled.length === there.settled.length
        ? there.open
        : undefined,
  };
}

function together(here: Notes, there: Notes): Notes {
  const bikes = { ...there.bikes, ...here.bikes };
  for (const key of Object.keys(there.bikes))
    if (here.bikes[key]) bikes[key] = both(here.bikes[key], there.bikes[key]);
  return { v: 1, last: here.last ?? there.last, bikes };
}

/**
 * Takes up what was kept elsewhere, where there is such a place. A browser with nothing of its own waits
 * for it, but only so long: what comes later is put together with what has been settled by then.
 */
export async function remembered(limitMs: number): Promise<void> {
  const { keeper } = window;
  if (!keeper) return;
  const came = keeper.read().then(
    (text) => {
      heard = true;
      const all = together(notes(), notesFrom(text));
      if (any(all)) change(all);
    },
    () => undefined,
  );
  if (any(notes())) return;
  await Promise.race([came, new Promise((late) => window.setTimeout(late, limitMs))]);
}

/** Whether the answers are kept anywhere but in this browser. */
export const keptElsewhere = (): boolean => heard;

/** Writes something down about a bike. */
export const note = (key: string, more: Partial<BikeNotes>) =>
  change({ ...notes(), bikes: { ...notes().bikes, [key]: { ...notesOn(key), ...more } } });

/** Notes which bike is open. */
export const opening = (key: string) => {
  if (notes().last !== key) change({ ...notes(), last: key });
};

/** A photo as it is kept: its picture, redrawn and so without the camera's tags, and its tracing. */
interface KeptPhoto {
  image: ArrayBuffer;
  study: SavedStudy;
}

/** One request to the browser's own store of files, or null where there is none or it refuses. */
function ask<T>(mode: IDBTransactionMode, act: (photos: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((done) => {
    const none = () => done(null);
    let opened: IDBOpenDBRequest;
    try {
      opened = window.indexedDB.open(PLACE, 1);
    } catch {
      none();
      return;
    }
    opened.onupgradeneeded = () => opened.result.createObjectStore('photos');
    opened.onerror = none;
    opened.onblocked = none;
    opened.onsuccess = () => {
      const base = opened.result;
      try {
        const work = base.transaction('photos', mode);
        const request = act(work.objectStore('photos'));
        work.oncomplete = () => {
          base.close();
          done(request.result);
        };
        work.onerror = work.onabort = () => {
          base.close();
          none();
        };
      } catch {
        base.close();
        none();
      }
    };
  });
}

/** Keeps one of the rider's own photos, with what was worked out about it, for the next visit. */
export async function keepPhoto(key: string, photo: WorkingPhoto, study: BikeStudy): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = photo.W;
  canvas.height = photo.H;
  canvas.getContext('2d')?.putImageData(photo.pixels, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
  if (!blob) return;
  const kept: KeptPhoto = { image: await blob.arrayBuffer(), study: packStudy(study, photo.W, photo.H) };
  await ask('readwrite', (photos) => photos.put(kept, key));
  const old = surplus(notes());
  if (old.length) await forget(old);
}

/** One of the rider's own photos, as it was kept, or null where it no longer is. */
export async function keptPhoto(key: string): Promise<{ photo: WorkingPhoto; study: BikeStudy } | null> {
  const kept = await ask('readonly', (photos) => photos.get(key) as IDBRequest<KeptPhoto | undefined>);
  if (!kept) return null;
  try {
    const photo = await photoFromFile(new Blob([kept.image], { type: 'image/jpeg' }));
    const { W, H } = kept.study;
    return photo.W === W && photo.H === H ? { photo, study: unpackStudy(kept.study) } : null;
  } catch {
    return null;
  }
}

/** Which of the rider's own photos are still here. A browser may drop them, or never have kept them. */
export const photosHere = async (): Promise<readonly string[]> =>
  ((await ask('readonly', (photos) => photos.getAllKeys())) ?? []).map(String);

/** Forgets some bikes, photos and all, or everything. */
export async function forget(keys?: readonly string[]): Promise<void> {
  const { last, bikes } = notes();
  const stays = (key: string) => keys !== undefined && !keys.includes(key);
  change({
    v: 1,
    last: last && stays(last) ? last : undefined,
    bikes: Object.fromEntries(Object.entries(bikes).filter(([key]) => stays(key))),
  });
  if (!keys) await ask('readwrite', (photos) => photos.clear());
  else for (const key of keys) await ask('readwrite', (photos) => photos.delete(key));
}
