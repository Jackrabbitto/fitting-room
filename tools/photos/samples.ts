/*
 * Makes the private preview's sample photos ready, so that each opens with its frame already traced
 * and a wheel goes on at once.
 *
 *     node --experimental-strip-types --no-warnings tools/photos/samples.ts
 *
 * For every photo listed in apps/web/public/real/samples.json it does what the app does with a
 * rider's own photo, writes what it found beside the photo, and notes the file in the list. The
 * photos are riders' own, lent for testing: they and what is written here are ignored by git.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BIKES } from '../../packages/catalogue/src/index.ts';
import { packStudy } from '../../apps/web/src/tryon/study.ts';
import { openTracer, readAsApp, ROOT } from './as-app.ts';

const REAL = path.join(ROOT, 'apps', 'web', 'public', 'real');

interface Sample {
  image: string;
  label: string;
  study?: string;
  bike?: string;
  size?: string;
  tyreMm?: number;
}

const tracer = await openTracer();
const list = JSON.parse(readFileSync(path.join(REAL, 'samples.json'), 'utf8')) as { samples: Sample[] };
for (const sample of list.samples) {
  const photo = await readAsApp(path.join(REAL, sample.image), tracer);
  if (!photo.first) {
    console.log(`${sample.image}: no wheels could be read`);
    continue;
  }
  const size = BIKES.find((b) => b.id === sample.bike)?.sizes.find((s) => s.id === sample.size);
  const study = await photo.trace({ tyreMm: sample.tyreMm, wheelbaseMm: size?.wheelbaseMm.value });
  sample.study = sample.image.replace(/\.[a-z]+$/, '') + '.study.json';
  const text = JSON.stringify(packStudy(study, photo.W, photo.H));
  writeFileSync(path.join(REAL, sample.study), text);
  const { left, right, wheelbaseMm } = study.measure;
  console.log(
    `${sample.image}: wheelbase ${wheelbaseMm.toFixed(0)}, rims ${left.rimDepthMm.toFixed(1)} and ${right.rimDepthMm.toFixed(1)} mm; ` +
      `${[...study.front.rear.parts, ...study.front.front.parts].map((p) => p.name).join(', ')}; ${(text.length / 1024).toFixed(0)} KB`,
  );
}
writeFileSync(path.join(REAL, 'samples.json'), JSON.stringify(list, null, 2) + '\n');
process.exit(0); // the model's threads would keep the script waiting
