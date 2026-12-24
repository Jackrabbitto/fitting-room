import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Sample as Listed } from '../../apps/web/src/tryon/photo.ts';
import { ROOT } from './as-app.ts';

/* The list of sample photos the private preview opens on, and where they are: see samples.ts. */

export const REAL = path.join(ROOT, 'apps', 'web', 'public', 'real');
/** The makers' bikes without a ground, for their wheels to be cut out of: see studio.ts. */
export const CUT_OUT = path.join(ROOT, '.cache', 'photos', 'studio');

export interface Sample extends Listed {
  /** The highest the bike reaches in the photo, in its pixels at the size the app works on it. */
  top?: number;
}

const LIST = path.join(REAL, 'samples.json');

export const readList = (): Sample[] =>
  (JSON.parse(readFileSync(LIST, 'utf8')) as { samples: Sample[] }).samples;
export const writeList = (samples: readonly Sample[]) =>
  writeFileSync(LIST, JSON.stringify({ samples }, null, 2) + '\n');
