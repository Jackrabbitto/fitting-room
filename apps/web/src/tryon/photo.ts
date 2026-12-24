import { ASPECT, drawSampleBike } from '@fitting-room/sample-bike';
import type { BikeIn } from '../room/arrange.ts';

/*
 * A photo to try parts on, held as pixels at a working size.
 *
 * A rider's photo is read in the page and stays in the page: nothing here sends it anywhere, and
 * the site's rules (public/_headers) leave it nowhere to go.
 */

/** A picture's pixels, RGBA, as they are handed to the worker. */
export interface PhotoPixels {
  W: number;
  H: number;
  px: Uint8ClampedArray;
}

/** What is known of a bike beyond what its photo shows: of a sample beforehand, of a rider's own as they say. */
export interface Known {
  bike?: string;
  size?: string;
  /** The tyres on it, and the widest its frame is sold as taking: 0 or nothing where nobody has said. */
  tyreMm?: number;
  widestMm?: number;
  /** The wheels on it, by their id in the catalogue. */
  wheels?: string;
}

export interface WorkingPhoto {
  W: number;
  H: number;
  pixels: ImageData;
  /**
   * The same photo with more pixels, when the camera gave more: the ruler reads this one, because
   * a rim's edge is placed to a fraction of a pixel and more pixels are more millimetres.
   */
  finer?: { W: number; H: number; pixels: ImageData };
  /** What to call it beside the picture. */
  label: string;
}

/**
 * The longest side a photo is worked on at: enough pixels to read a rim to a millimetre or two,
 * few enough to redraw both wheels as a slider moves.
 */
export const LONGEST = 1800;

/** The longest side the ruler reads at. */
export const LONGEST_READ = 2800;

function pixelsAt(source: CanvasImageSource, w: number, h: number, longest: number) {
  const k = Math.min(1, longest / Math.max(w, h));
  const W = Math.max(1, Math.round(w * k));
  const H = Math.max(1, Math.round(h * k));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) throw new Error('This device could not open a drawing surface.');
  c.imageSmoothingQuality = 'high';
  c.drawImage(source, 0, 0, W, H);
  return { W, H, pixels: c.getImageData(0, 0, W, H) };
}

function shrunk(source: CanvasImageSource, w: number, h: number, label: string): WorkingPhoto {
  const work = pixelsAt(source, w, h, LONGEST);
  const finer = Math.max(w, h) > LONGEST * 1.1 ? pixelsAt(source, w, h, LONGEST_READ) : undefined;
  return { ...work, finer, label };
}

/** A photo from an address on this site, or from a file's own in-page address. */
export async function photoFrom(url: string, label: string): Promise<WorkingPhoto> {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode(); // an image element turns a phone's sideways photo the right way up itself
  return shrunk(img, img.naturalWidth, img.naturalHeight, label);
}

/** The rider's own photo, from the file they picked or just took. */
export async function photoFromFile(file: Blob): Promise<WorkingPhoto> {
  const url = URL.createObjectURL(file);
  try {
    return await photoFrom(url, 'Your photo');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The drawn sample bike: a stand-in for a photo, in builds that carry no photo. */
export function drawnSample(): WorkingPhoto {
  const W = 1600;
  const H = Math.round(W / ASPECT);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) throw new Error('This device could not open a drawing surface.');
  drawSampleBike(c, W, H);
  return { W, H, pixels: c.getImageData(0, 0, W, H), label: 'A drawn sample' };
}

/** A sample photo a private build carries, and what is known of the bike in it. */
export interface Sample extends Known {
  image: string;
  /** What was worked out about it beforehand, so it opens ready to try wheels on. */
  study?: string;
  label: string;
  /** What there is to know of the photo beside the bike's name, for a list. */
  about?: string;
  /** A small copy of it, for a list. */
  thumb?: string;
  /** The wheel it is first shown with. */
  tries?: string;
  /** Where the bike is in it, so that the screen has its shape before the photo is here. */
  place?: BikeIn;
  /** The whole photo, some sixty pixels wide and in the list itself: shown out of focus until the photo is here. */
  soft?: string;
  /**
   * Whether it is no rider's photo but the bike as its maker sells and pictures it, on a white ground: it
   * stands in the room itself then, with no photo round it.
   */
  studio?: boolean;
  /** Its own wheel by itself, where its maker's picture of that is not among the wheels to try. */
  card?: string;
}

declare const __HAS_SAMPLES__: boolean;

/**
 * The sample photos this build carries, if any. They are riders' own photos, lent for a private
 * preview: they are not in the repository, so most builds carry none and do not go looking, unless
 * the address says to (`?photos`), as for the makers' pictures. `?drawn` asks for the drawn bike.
 */
export async function loadSamples(): Promise<Sample[]> {
  const asked = new URLSearchParams(window.location.search);
  if (asked.has('drawn') || !(__HAS_SAMPLES__ || asked.has('photos'))) return [];
  try {
    const answer = await fetch(new URL('real/samples.json', document.baseURI));
    if (!answer.ok) return [];
    const list = (await answer.json()) as { samples?: Sample[] };
    return list.samples ?? [];
  } catch {
    return [];
  }
}

export const sampleUrl = (name: string) => new URL(`real/${name}`, document.baseURI).href;
