import type { WheelName } from '../showroom/spec.ts';

/*
 * Makers' photos, cut into layers by tools/photos and listed in real/manifest.json. The photos
 * are the makers' property: they are not in the repository, so a build without them simply has
 * no photo view.
 */

/** Where one of a bike photo's wheels is, in the photo's pixels. Radii are measured across the photo. */
export interface WheelPlace {
  cx: number;
  cy: number;
  /** The rim's inner edge, as the bike was shot. */
  rimIn: number;
  /** Where rim meets tyre: 317 mm, the ruler. */
  rimEdge: number;
  /** The furthest out the cut along the tyre's inner edge runs: a wheel put in must reach under it. */
  cutMost: number;
  tyre: number;
  /** The rim depth the photo shows, in millimetres. */
  depthMm: number;
  tyreHeightMm: number;
}

export interface BikePhoto {
  maker: string;
  /** What the photo shows, in words. */
  shows: string;
  /** The page the photo was found on. */
  page: string;
  /** The bike with its rims and spokes lifted out. */
  image: string;
  /** The rims and spokes that were lifted out: the wheels it was shot with. */
  stock: string;
  /** The bike with neither wheels nor tyres: what a 3D bike wears. Only some builds carry it. */
  skin?: string;
  width: number;
  height: number;
  /** How much flatter than round its wheels are: the camera looked down on it a little. */
  squash: number;
  pxPerMm: number;
  wheelbaseMm: number;
  /** The frame size in the photo, as told from its wheelbase. */
  size: string | null;
  sizeNote: string | null;
  scaleFrom: string;
  wheels: Record<WheelName, WheelPlace>;
}

/** One wheel, photographed square-on and lifted off its backdrop. */
export interface WheelPhoto {
  image: string;
  size: number;
  cx: number;
  cy: number;
  rimOut: number;
  rimIn: number;
  depthAsShotMm: number;
}

export interface WheelsetPhotos {
  maker: string;
  page: string;
  /** A small picture of it, for a card. */
  card?: string;
  rear: WheelPhoto;
  front: WheelPhoto;
}

export interface PhotoManifest {
  readOn: string;
  bikes: Record<string, BikePhoto>;
  wheels: Record<string, WheelsetPhotos>;
}

/** Where the photo layers are served from, relative to the page. */
export const photoUrl = (name: string) => `${import.meta.env.BASE_URL}real/${name}`;

declare const __HAS_PHOTOS__: boolean;

/**
 * The list of photos this build carries, or nothing when it carries none. A build without them
 * does not ask for the list at all, unless the address says to (`?photos`), which is how the
 * checks hand the page their stand-in drawings.
 */
export async function loadManifest(): Promise<PhotoManifest | null> {
  if (!__HAS_PHOTOS__ && !new URLSearchParams(window.location.search).has('photos')) return null;
  try {
    const answer = await fetch(photoUrl('manifest.json'));
    if (!answer.ok || !(answer.headers.get('content-type') ?? '').includes('json')) return null;
    const list = (await answer.json()) as PhotoManifest;
    return list && typeof list === 'object' && list.bikes ? list : null;
  } catch {
    return null;
  }
}
