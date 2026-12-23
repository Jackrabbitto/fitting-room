import type { BikeStudy } from '@fitting-room/core';
import { photoFromFile, type Known, type WorkingPhoto } from '../tryon/photo.ts';
import { packStudy, unpackStudy, type SavedStudy } from '../tryon/study.ts';

/*
 * What this device keeps between visits, so that the next one starts where the last one ended: the
 * bike, what was said of it, the wheels tried on it, and the rider's own photos with their tracing.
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
  /** The wheels tried on it, by their id in the catalogue, the last tried last. */
  tried: string[];
}

export interface Notes {
  v: 2;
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
const NOTHING: BikeNotes = { tried: [] };
/** The rider's own photos that are kept, the oldest going first. */
const OWN_KEPT = 4;
/** How many wheels are remembered as tried on a bike. */
const TRIED_KEPT = 40;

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

const isList = (all: unknown): all is string[] =>
  Array.isArray(all) && all.every((one) => typeof one === 'string');

/** Wheels in the order they were tried, each where it was tried last. */
const inOrder = (all: readonly string[]): string[] =>
  all.filter((id, i) => all.lastIndexOf(id) === i).slice(-TRIED_KEPT);

/** The notes on one bike, or none where they are in no form that is known. */
function bikeFrom(one: unknown): BikeNotes | null {
  const { known, tried } = (one ?? {}) as { known?: Known; tried?: unknown };
  const about = known && typeof known === 'object' ? { known } : {};
  return isList(tried) ? { ...about, tried: inOrder(tried) } : null;
}

/** Reads notes back: whatever is not in a form this app has written is left behind, not guessed at. */
export function notesFrom(text: string | null): Notes {
  const blank: Notes = { v: 2, bikes: {} };
  if (!text) return blank;
  let read: { v?: unknown; last?: unknown; bikes?: unknown };
  try {
    read = JSON.parse(text) as typeof read;
  } catch {
    return blank;
  }
  if ((read?.v !== 1 && read?.v !== 2) || typeof read.bikes !== 'object' || read.bikes === null) return blank;
  // The first version of the app put questions about the wheels. What was said of a bike is taken over from
  // it, and what was answered is not: whoever comes from there starts this one at its beginning.
  const first = read.v === 1;
  const bikes = Object.entries(read.bikes).flatMap(([key, one]): [string, BikeNotes][] => {
    const bike = bikeFrom(first ? { known: (one as { known?: unknown } | null)?.known, tried: [] } : one);
    return bike ? [[key, bike]] : [];
  });
  const last = typeof read.last === 'string' && (!first || isOwn(read.last)) ? read.last : undefined;
  return { v: 2, last, bikes: Object.fromEntries(bikes) };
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

/** Two sets of notes on a bike as one: what was tried here comes after what was tried there. */
const both = (here: BikeNotes, there: BikeNotes): BikeNotes => ({
  ...((here.known ?? there.known) && { known: { ...there.known, ...here.known } }),
  tried: inOrder([...there.tried, ...here.tried]),
});

function together(here: Notes, there: Notes): Notes {
  const bikes = { ...there.bikes, ...here.bikes };
  for (const key of Object.keys(there.bikes))
    if (here.bikes[key]) bikes[key] = both(here.bikes[key], there.bikes[key]);
  return { v: 2, last: here.last ?? there.last, bikes };
}

/**
 * Takes up what was kept elsewhere, where there is such a place. A browser with nothing of its own waits
 * for it, but only so long: what comes later is put together with what has been tried by then.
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

/** Whether the notes are kept anywhere but in this browser. */
export const keptElsewhere = (): boolean => heard;

/** Writes something down about a bike. */
export const note = (key: string, more: Partial<BikeNotes>) =>
  change({ ...notes(), bikes: { ...notes().bikes, [key]: { ...notesOn(key), ...more } } });

/** Notes that a wheel has been on a bike. */
export const tried = (key: string, id: string) => {
  const { tried: all } = notesOn(key);
  if (all.at(-1) !== id) note(key, { tried: inOrder([...all, id]) });
};

/** Notes which bike is open. */
export const opening = (key: string) => {
  if (notes().last !== key) change({ ...notes(), last: key });
};

/**
 * A photo as it is kept: its picture, redrawn and so without the camera's tags, and its tracing. Until that
 * is done the picture is kept as fine as it is read.
 */
interface KeptPhoto {
  image: ArrayBuffer;
  study?: SavedStudy;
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

/**
 * Keeps one of the rider's own photos for the next visit, with what was worked out about it. Without that,
 * it is one that is still being worked on, which they may leave before it is done.
 */
export async function keepPhoto(key: string, photo: WorkingPhoto, study?: BikeStudy): Promise<void> {
  const { W, H, pixels } = study ? photo : (photo.finer ?? photo);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.getContext('2d')?.putImageData(pixels, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
  if (!blob) return;
  const kept: KeptPhoto = { image: await blob.arrayBuffer(), study: study && packStudy(study, W, H) };
  await ask('readwrite', (photos) => photos.put(kept, key));
  const old = surplus(notes());
  if (old.length) await forget(old);
}

/** One of the rider's own photos, as it was kept, or null where it no longer is. */
export async function keptPhoto(key: string): Promise<{ photo: WorkingPhoto; study?: BikeStudy } | null> {
  const kept = await ask('readonly', (photos) => photos.get(key) as IDBRequest<KeptPhoto | undefined>);
  if (!kept) return null;
  try {
    const photo = await photoFromFile(new Blob([kept.image], { type: 'image/jpeg' }));
    if (!kept.study) return { photo };
    const { W, H } = kept.study;
    return photo.W === W && photo.H === H ? { photo, study: unpackStudy(kept.study) } : null;
  } catch {
    return null;
  }
}

/** The rider's own photos that are still here. A browser may drop them, or never have kept them. */
export async function picturesHere(): Promise<ReadonlyMap<string, Blob>> {
  const keys = (await ask('readonly', (photos) => photos.getAllKeys())) ?? [];
  const all = await Promise.all(
    keys.map(async (key) => {
      const kept = await ask('readonly', (photos) => photos.get(key) as IDBRequest<KeptPhoto | undefined>);
      return kept ? [[String(key), new Blob([kept.image], { type: 'image/jpeg' })] as const] : [];
    }),
  );
  return new Map(all.flat());
}

/** Forgets some bikes, photos and all, or everything. */
export async function forget(keys?: readonly string[]): Promise<void> {
  const { last, bikes } = notes();
  const stays = (key: string) => keys !== undefined && !keys.includes(key);
  change({
    v: 2,
    last: last && stays(last) ? last : undefined,
    bikes: Object.fromEntries(Object.entries(bikes).filter(([key]) => stays(key))),
  });
  if (!keys) await ask('readwrite', (photos) => photos.clear());
  else for (const key of keys) await ask('readwrite', (photos) => photos.delete(key));
}
