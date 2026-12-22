# CLAUDE.md: Fitting Room

Standing rules for Claude Code sessions in this repository. Read `docs/STATUS.md` next: it says
where the build stands and what is waiting on the founder.

The build brief is the founder's document, "Fitting Room: build brief for Claude Code", kept in
the founder's Claude documents. If `docs/BRIEF.md` exists it is a copy; if not, ask the founder
for it before planning work beyond what `docs/STATUS.md` lists.

## What this is

A mobile web app that shows a rider new parts on their bike, at true scale, before they buy.
Since 22 December 2026 the centrepiece is a 3D showroom: an original bike model, built to scale
from geometry numbers, lit like a car in a studio, with the controls in Bonk's design language.
Real bikes are drawn as generic frames on their makers' published geometry, and named wheelsets
and groupsets bring their makers' published numbers, from `packages/catalogue`. The photo ruler
from the prototype is kept underneath, in `packages/core`.

## Hard rules

1. **Geometry never comes from a generative model.** Parts are placed by `packages/core`'s
   skeleton from numbers in millimetres, and built in millimetres. Do not eyeball a position.
2. **Brands and makers' photos.** The founder's direction, 22 December 2026: the product is
   about how real products look on a rider's bike, so real looks are the aim. The founder has
   approved fetching makers' own product photos for the private preview, and riders bringing
   their own photos. Makers' photos and logos are the makers' property: they are fetched by
   `tools/photos` into `.cache/` and `apps/web/public/real/`, both ignored by git, and never
   committed, never deployed to a public site, and shown only in the founder's private preview.
   A public launch needs each maker's permission, or a dealer or affiliate agreement covering
   its images: ask the founder before any such step. Never draw a maker's logo or frame shape
   from memory. Where there is no photo, a named bike or part is drawn in this app's own shapes
   and lettering on the maker's numbers, and the app says so. Names cleared by the founder:
   Cervélo, Canyon, Specialized, ENVE, Zipp, Scope, Shimano, Campagnolo, SRAM, and "a variety of
   brands" for wheels. The Sources sheet says the app is not affiliated with any maker.
3. **Every number has a source.** A real bike or part joins `packages/catalogue` only as
   `Sourced` values: the number, its unit, the address of the page it was read on, the day, whose
   number it is (`claimed`, `measured`, `rider`, or `derived` when worked out from the maker's
   other numbers) and how it was read. `how: 'extract'` means a search engine's extract of the
   page, not the page: such a number is provisional and the app marks it so. Never fill a number
   from memory. Where sources disagree, keep the maker's and say so in the entry's `note`. The
   catalogue's check fails on a number with no source, no unit or a read date over twelve months
   old, and on a geometry chart whose numbers do not give its own wheelbase.
4. **Never say a part fits.** The app may say published numbers show a conflict, or show none.
   Cockpit numbers are labelled a preview, not a bike fit.
5. **Privacy.** A rider's photo stays on the device until they press a button that sends it.
   Location data is stripped before any upload. Keys for outside services live only in server
   functions and Netlify's environment settings, never in the app or this repository.
   `apps/web/public/_headers` enforces the first of these: loosen its `connect-src` only on
   purpose, for a named server function.
6. **Ask the founder first** before adding a brand, a paid service, a licensed 3D model, or any
   dependency that sends photos anywhere.
7. **Deploys cost the founder credits.** Do not deploy to Netlify unless asked. Check work with the local
   preview and screenshots; deploy once per milestone or batch of fixes.
8. **`prototype/` is frozen.** Do not edit `prototype/app`. The core is checked against it.

## The look

The founder's direction: a showroom for a high-end car, a polished and modern interface, Bonk's
design language, nothing cartoonish.

- Tokens are at the top of `apps/web/src/styles.css`: a near-black with a breath of green, warm
  off-white ink, hairlines, glass over the scene, and one accent, the Studio's green. Flags use
  the logo's pink.
- Type: Departure Mono for every label, button and number, on its 11 px grid (11, 13.75, 16.5,
  22, 44). IBM Plex Sans for sentences. Both are self-hosted; the page asks no other site for
  anything.
- The 3D scene is lit by `apps/web/src/showroom/environment.ts`. Chrome mirrors Bonk's room: a
  chequered floor, a gridded window, blue and pink light.
- Motion is short and answers a touch. Everything has a still version for Reduce Motion.

## How to work

- Write the check that decides a piece of work is done first, then the feature.
- Keep `packages/core` free of page code. It is type-checked with no DOM and no Node types.
- Look at a real screenshot at phone size before calling any screen done: `npm run shots` writes
  them to `shots/`. Sizes that matter: 390 by 760, 390 by 664 (an iPhone with Safari's bars
  showing), 360 by 640.
- A change is done when `npm run check` and `npm run e2e` pass and the screenshots have been
  looked at.
- Commit in small steps with messages that say what changed and why. `main` is what gets
  deployed, so merge to it at milestone or batch boundaries.

### Commands

```sh
npm run dev        # the app on a local server
npm run check      # format, lint, types, unit checks
npm run e2e        # build, then drive the app in Chrome (Playwright)
npm run shots      # screenshots to shots/
npm test           # unit checks only
npm run test:watch
npm run prototype  # the original prototype page
node scripts/make-icons.mjs   # redraw the app icons
```

In a Claude Code cloud session Chrome is already installed where Playwright does not look. Run
the browser checks with `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium npm run e2e`.

## Map

- `packages/catalogue/src/{bikes,wheelsets,groupsets}.ts`: real bikes and parts, as sourced
  numbers. `sourced.ts` is the rule every number follows. To add a bike, add its chart's rows and
  the page they were read on; the check holds the chart against its own wheelbase.
- `apps/web/src/showroom/spec.ts`: what a bike is, as numbers; the sample frames; the frames,
  wheelsets and groupsets on offer; the options.
- `apps/web/src/showroom/parts/`: one builder per part family, in millimetres about the bottom
  bracket. `frame.ts` holds the three generic frame families and keeps each clear of its tyres.
  `decal.ts` sets what is printed on a rim. `loft.ts` makes every tube.
- `apps/web/src/showroom/bike.ts`: assembles the parts and rebuilds only what a change touches.
- `apps/web/src/showroom/stage.ts`: renderer, floor, reflection, camera moves.
- `apps/web/src/showroom/readouts.ts`: every number and sentence shown beside the bike, and the
  list behind the Sources sheet.
- `apps/web/src/App.tsx`, `apps/web/src/ui/`: the tray, tabs, rulers and readouts.
- `apps/web/src/photo/`, `apps/web/src/ui/PhotoStage.tsx`: the photo view. A maker's photo of a
  bike, cut into layers, with another maker's wheel photos laid in behind the frame at true scale.
- `tools/photos/`: fetches the makers' photos listed in `sources.json` and cuts them
  (`layers.py`, `build.py`; Python with OpenCV). It needs the makers' sites reachable. Look at the
  sheets it writes to `.cache/photos/sheets` before showing anything. The checks drive the photo
  view with stand-in drawings (`apps/web/e2e/photos.ts`), never with makers' photos.
- `packages/core/src/skeleton.ts`: geometry chart in, points out.
- `packages/core/src/{ruler,morph,find,rings,image}.ts`: the photo ruler, ported from the prototype.
- `packages/core/test/`: unit checks, the wheel finder on generated photos, and the port checked
  against the prototype bit for bit.
- `packages/catalogue/test/`: the data check.
