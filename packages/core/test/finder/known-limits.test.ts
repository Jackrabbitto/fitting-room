import { describe, expect, it } from 'vitest';
import { makePhoto, type PhotoSpec } from '../support/photos.ts';
import {
  errorsOf,
  failures,
  fitWithMisses,
  fixedMisses,
  randomMisses,
  TOLERANCE,
  type Prepared,
} from './checks.ts';
import { quarter, toGray } from '../../src/index.ts';

/*
 * Where the finder is known to go wrong, measured on generated photos in M0. The prototype has
 * the same limits: the port matches it to the bit.
 *
 * Each `it.fails` below states what the finder should do and does not do yet. When a fix lands,
 * that check starts passing, the run goes red, and the marker comes off. These are targets for
 * M1, whose first job is the ruler on real photos.
 */

async function prepared(spec: PhotoSpec): Promise<Prepared> {
  const photo = await makePhoto(spec);
  const gray = toGray(photo.rgba, photo.W, photo.H);
  return { photo, gray, quarter: quarter(gray, photo.W, photo.H) };
}

const within = (p: Prepared) => {
  const e = errorsOf(fitWithMisses(p, [0, 0], [0, 0]), p.photo);
  expect(e.centrePx).toBeLessThanOrEqual(TOLERANCE.centrePx);
  expect(e.depthMm).toBeLessThanOrEqual(TOLERANCE.depthMm);
  expect(e.wheelbasePct).toBeLessThanOrEqual(TOLERANCE.wheelbasePct);
};

describe('known limits of the wheel finder', () => {
  /*
   * Shallow rims. The rim edge is looked for between 84% and 95.5% of the tyre's radius. On a
   * rim under about 35 mm deep (with a 28 mm tyre) the rim's inner edge falls inside that band,
   * and where it is the stronger line it is taken for the rim edge. The scale then comes out 6
   * to 11% large, and the depth falls back to a stand-in 40 mm.
   */
  const shallow: PhotoSpec = {
    name: '30 mm rims',
    backdrop: 'garage',
    rimDepthMm: { rear: 30, front: 30 },
    noise: 3,
    jpeg: 80,
    seed: 3030,
  };

  it.fails('reads a rim shallower than about 35 mm', async () => {
    within(await prepared(shallow));
  });

  it('says it is unsure about a shallow rim, so the rider is asked to place the rings', async () => {
    const p = await prepared(shallow);
    const fit = fitWithMisses(p, [0, 0], [0, 0]);
    expect(fit.rear.sure).toBe(false);
    expect(fit.front.sure).toBe(false);
  });

  /*
   * Dark walls. The tyre is drawn at brightness 23 out of 255. Against a wall at 44 or darker
   * the tyre's edge is lost and another ring is read as the rim: the wheelbase comes out about
   * 16% off. From 65 up, every fit lands.
   */
  const nearBlack: PhotoSpec = {
    name: 'wall nearly as dark as the tyre',
    backdrop: 'dark',
    wallLevel: 40,
    vignette: 0.3,
    noise: 4,
    jpeg: 80,
    seed: 37,
  };

  it.fails('finds the rim against a wall nearly as dark as the tyre', async () => {
    within(await prepared(nearBlack));
  });

  it('says it is unsure against a wall nearly as dark as the tyre', async () => {
    const p = await prepared(nearBlack);
    const fit = fitWithMisses(p, [0, 0], [0, 0]);
    expect(fit.rear.sure && fit.front.sure).toBe(false);
  });

  /*
   * Dim walls. With the wall between about 53 and 62, one to five tap pairs in a hundred put
   * the front wheel some 19 pixels off, with a squeeze that is not there. Which pairs fail
   * shifts with the smallest change to the photo, so this holds the line at nine in ten rather
   * than naming one. Every wrong fit seen was flagged unsure. M1 should take this to all.
   */
  it('fits at least nine tap pairs in ten on a dim wall', async () => {
    const p = await prepared({
      name: 'dim wall',
      backdrop: 'dark',
      wallLevel: 59,
      vignette: 0.3,
      noise: 4,
      jpeg: 80,
      seed: 37,
    });
    const pairs = [...fixedMisses(), ...randomMisses(40, 77)];
    const wrong = failures(p, pairs);
    expect(wrong.length).toBeLessThanOrEqual(pairs.length / 10);
    for (const report of wrong) expect(report).toContain('sure false');
  });
});
