import { execFileSync } from 'node:child_process';
import { copyFileSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
 * Packs the app for a private preview shown as a page on claude.ai, in `apps/web/dist/preview`, and lists
 * its files. It carries the makers' pictures and the sample photos of this machine, so it is for the
 * founder alone: see rules 2 and 5 in CLAUDE.md.
 *
 *   node --experimental-strip-types --no-warnings tools/preview/make.ts
 *
 * Run it last: an ordinary build empties `dist`.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '../../apps/web');
const OUT = join(WEB, 'dist/preview');

/** What the page is, for whoever looks for it later. */
const ABOUT =
  'A fitting room for bike wheels. It opens on a photo of a bike and a question such as how deep is too ' +
  'deep, and puts two real wheelsets on it in the same spot, at true scale. You keep one by eye, then see ' +
  'its depth, weight and tyre sizes, and finish against the wheels already on the bike. You can bring a ' +
  'photo and a question of your own. Dark and showroom-like, with pixel lettering and one green accent: a ' +
  'wheel visualiser, or virtual try-on.';

execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', OUT, '--emptyOutDir'], {
  cwd: WEB,
  stdio: ['ignore', 'ignore', 'inherit'],
});

// what only a site of its own has a use for
for (const name of readdirSync(OUT))
  if (/^(_headers|manifest\.webmanifest|apple-touch-icon\.png|icon.*)$/.test(name)) rmSync(join(OUT, name));

let page = readFileSync(join(OUT, 'index.html'), 'utf8');
const put = (what: RegExp, by: string) => {
  if (!what.test(page)) throw new Error(`The page has no ${what}`);
  page = page.replace(what, by);
};
for (const rel of ['manifest', 'icon', 'apple-touch-icon'])
  put(new RegExp(`\\s*<link rel="${rel}"[^>]*>`), '');
put(/<\/title>/, `</title>\n    <meta name="claude:search" content="${ABOUT}" />`);
put(/<script type="module"/, '<script src="./host.js"></script>\n    <script type="module"');

// the first bike is asked for with the page, not once the app has come and looked up which it is
const { samples } = JSON.parse(readFileSync(join(OUT, 'real/samples.json'), 'utf8')) as {
  samples: { image: string; study?: string }[];
};
const [{ image, study }] = samples;
const early = ['samples.json', 'manifest.json', ...(study ? [study] : [])].map(
  (name) => `<link rel="preload" as="fetch" crossorigin href="./real/${name}" />`,
);
early.unshift(`<link rel="preload" as="image" href="./real/${image}" />`);
put(/<script src="\.\/host\.js"/, `${early.join('\n    ')}\n    <script src="./host.js"`);
writeFileSync(join(OUT, 'index.html'), page);
copyFileSync(join(HERE, 'host.js'), join(OUT, 'host.js'));

const files = readdirSync(OUT, { recursive: true, withFileTypes: true })
  .filter((one) => one.isFile())
  .map((one) => join(one.parentPath, one.name));
const size = files.reduce((all, path) => all + statSync(path).size, 0);
writeFileSync(
  join(WEB, 'dist/preview-files.json'),
  JSON.stringify(files.map((path) => ({ as: relative(OUT, path), path }))),
);
console.log(`${files.length} files, ${(size / 1048576).toFixed(1)} MB, in ${OUT}`);
