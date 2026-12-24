# CLAUDE.md: Fitting Room

Standing rules for Claude Code sessions in this repository. Read `docs/STATUS.md` next: it says
where the build stands and what is waiting on the founder.

The build brief is the founder's document, "Fitting Room: build brief for Claude Code", kept in
the founder's Claude documents. If `docs/BRIEF.md` exists it is a copy; if not, ask the founder
for it before planning work beyond what `docs/STATUS.md` lists.

## What this is

A mobile web app that shows a rider new wheels on a photo of their own bike, at true scale, before
they buy. It opens on a real bike as its maker pictures it, with the wheels it is sold with on one side of a
line and new ones on the other, one line that says what it is for, a row of real wheels to put on it, five
more bikes to pick from, and one button for a photo of the rider's own bike.

The photo is measured by its own wheels, on the device; what stands in front of the wheels is
traced; and a wheel goes on as its maker's own picture, behind the frame, at its published depth, on
a tyre that suits it: a road wheel on road tyres, a gravel wheel on gravel ones, whatever the bike had on.
The founder's test, 23 December 2026: the point is "understanding what different
wheel brands and models will look like on the user's bike". So offer a part only if picking it
changes the picture into that part, and keep any control that only feeds the measuring out of the
way.

Riders' photos are often taken from an angle, with leaves in front or a wheel cut by the frame's
edge. They get wheels too, with nothing to tap: hold every change to those photos as well.

A 3D showroom and a view of its own for makers' studio photos were both tried first and set aside. Both
are still in the code, behind the bench's Photo tab, and get no more work unless the founder asks. The
makers' pictures of whole bikes are back as the bikes to start with, read, traced and given wheels just as a
rider's photo is. Real bikes and parts bring their makers' published numbers, from `packages/catalogue`.

## The rule for every screen

The founder's, 23 December 2026, for every visit and not just the first minute:

> Every screen must leave me able to do something I couldn't do before it: read something, respond
> differently, or decide something. If a screen only welcomes, explains, tests, encourages or reports
> progress, cut it.

The loop: open straight on something real; do one thing with it; do it again with less help; leave
with something of use in real life; the next round builds on what was just done.

The first screen made from this put two unnamed wheels on a bike and asked which was better. The
founder turned it down the same day: "I have no idea what this is for and took a long time to figure it
out. Even when i had context about what this is, it took me a long time, imagine someone without
context". So, in this app:

- What it is for has to be plain at a glance to somebody who has never heard of it. No quiz, no "A or
  B", nothing hidden: every wheel has its picture, and the one on the bike its name and its numbers.
- The wheel in the middle of the row is the one on the bike. One tap or one swipe puts on another. The row
  rolls sideways and moves no other way.
- What the rider already owns is always there to compare with: the wheels on it now in the same row, and one
  line that sets the new wheel beside them. "Before" puts them back everywhere: on the bike, in the middle
  of the row, and in the name and the numbers. "Keep your wheels" is a good answer: never write one that
  makes it look like a lesser one.
- Picking a bike shows that bike. Never give a photo of one the name of another: only a photo of the
  rider's own can be told which bike it is.
- The rider's own photo is always one tap away, and the next visit opens on it.
- The renderer and the measuring stay as they are unless the founder asks.
- Before adding a line of text or a control, say what the rider can do after it that they could not
  do before. If there is no answer, leave it out.

## Hard rules

1. **Geometry never comes from a generative model.** Parts are placed by `packages/core` from
   numbers in millimetres. Do not eyeball a position. The segmentation model the app runs is not
   an exception: it only says which pixels are fork or tyre, and what it says is held against what
   the part must look like before it is used.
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
   Cervélo, Canyon, Specialized, ENVE, Zipp, Scope, Shimano, Campagnolo, SRAM, and for wheels DT
   Swiss, Cadex, Bontrager and "a variety of brands", which is how Reserve and Roval are in. The
   Sources sheet says the app is not affiliated with any maker. Shimano's site refuses automated
   visits: leave it alone.
3. **Every number has a source.** A real bike or part joins `packages/catalogue` only as
   `Sourced` values: the number, its unit, the address of the page it was read on, the day, whose
   number it is (`claimed`, `measured`, `rider`, or `derived` when worked out from the maker's
   other numbers) and how it was read. `how: 'extract'` means a search engine's extract of the
   page, not the page: such a number is provisional and the app marks it so. Never fill a number
   from memory. Where sources disagree, keep the maker's and say so in the entry's `note`. The
   catalogue's check fails on a number with no source, no unit or a read date over twelve months
   old, and on a geometry chart whose numbers do not give its own wheelbase.
4. **Never say a part fits.** The app may say published numbers show a conflict, or show none.
   Nor refuse one: a gravel wheel on a road frame is "up to the owner's discretion" (the founder,
   23 December 2026), so show it, give both makers' numbers and leave the call to the rider. What a
   maker only suggests is no conflict. Cockpit numbers are labelled a preview, not a bike fit.
5. **Privacy.** A rider's photo stays on the device until they press a button that sends it.
   Riders' photos lent for testing, the founder's included, are never committed: they live in
   `.cache/real-photos` and, for the private preview's samples, `apps/web/public/real`, both
   ignored by git, with the camera's tags removed.
   Location data is stripped before any upload. Keys for outside services live only in server
   functions and Netlify's environment settings, never in the app or this repository.
   `apps/web/public/_headers` enforces the first of these: loosen its `connect-src` only on
   purpose, for a named server function.
6. **Ask the founder first** before adding a brand, a paid service, a licensed 3D model, or any
   dependency that sends photos anywhere.
7. **Deploys cost the founder credits.** Do not deploy to Netlify, or change what is live, unless
   the founder says yes. A new direction is shown in a private preview of its own first. Check work
   with the local preview and screenshots; deploy once per milestone or batch of fixes.
8. **`prototype/` is frozen.** Do not edit `prototype/app`. The core is checked against it.

## The look

The founder's direction: a showroom for a high-end car, a polished and modern interface, Bonk's
design language, nothing cartoonish, and room for a brighter white background.

The first screen (`apps/web/src/room/room.css`, all of it under `.room`):

- The photo is the hero, and as large as the screen allows. In front of it is a white floor where the
  wheels stand. Everything else is quiet: when in doubt, take something away.
- A maker's picture is on pure white, and is laid over the room's own light with `mix-blend-mode: multiply`,
  so that only the bike shows. Whatever holds it must not be isolated, or the white comes back.
- One colour, Bonk's blue `#0000fc`, for the one thing to press. Black marks what is chosen. Published
  numbers at odds are in purple.
- One typeface, Mona Sans, set wide where it is large. Its tabular figures come with slashed zeros:
  leave them off. Nothing under 13 px, nothing in capitals.
- A filled or outlined capsule is something to do or to choose. Words with a small arrow head open more.
- The one in the middle leads: the other wheels are smaller and paler, and grow as they come there. On a
  phone the edge of the screen cuts through one; anything wider has arrows, and only whole ones between.
- Motion is short and answers a touch, but for the line that sweeps across as the page opens.
  Everything has a still version for Reduce Motion.

The bench and the 3D showroom keep the look from before it: tokens at the top of
`apps/web/src/styles.css`, Departure Mono on its 11 px grid for labels and numbers, IBM Plex Sans for
sentences. The 3D scene is lit by `apps/web/src/showroom/environment.ts`. All fonts are self-hosted: the
page asks no other site for anything.

## How to work

- Write the check that decides a piece of work is done first, then the feature.
- Keep `packages/core` free of page code. It is type-checked with no DOM and no Node types.
- The ruler is held to real photos with `npm run ruler`, which reads them from
  `.cache/real-photos` (see the top of `packages/core/scripts/real-photos.ts`). Run it after any
  change to how a photo is read, and look at the rings it draws in `.cache/real-photos/read`
  before trusting its numbers. A change that helps one photo often hurts another.
- Checks use drawings, and real photos have caught what drawings did not every time. Look at each
  change to the tracing or the swap on every photo in `.cache/real-photos`, enlarged.
- Look at a real screenshot at phone size before calling any screen done: `npm run shots` writes
  them to `shots/`. Sizes that matter: 390 by 664 (an iPhone with Safari's bars showing), 390 by 610 (the
  same in another app's page), 390 by 760, 360 by 640, and 844 by 390 (a phone on its side).
- A screenshot shows where a screen ends up. Look at what is on it on the way there as well, frame by frame
  on a slowed phone: as it opens, as another bike is picked, as a photo is brought. A dark flash and one bike
  over another got past every check that waited for the end.
- A change is done when `npm run check` and `npm run e2e` pass and the screenshots have been
  looked at.
- Commit in small steps with messages that say what changed and why. `main` is what gets
  deployed, so merge to it at milestone or batch boundaries.

### Commands

```sh
npm run dev        # the app on a local server
npm run check      # format, lint, types, unit checks
npm run e2e        # build, then drive the app in Chrome (Playwright)
npm run ruler      # read and trace the real photos in .cache/real-photos, if any are there
npm run shots      # screenshots to shots/
npm test           # unit checks only
npm run test:watch
npm run prototype  # the original prototype page
node scripts/make-icons.mjs   # redraw the app icons

# the private preview's pictures: makers' wheels; makers' bikes laid out; then those and the riders' photos
# traced beforehand (all of them, or those with one of these in their names: two or three runs can go at once)
.venv/bin/python tools/photos/build.py [ids]
node --experimental-strip-types --no-warnings tools/photos/studio.ts
node --experimental-strip-types --no-warnings tools/photos/samples.ts [part of a name ...]
# the private preview itself, in apps/web/dist/preview: run it last, a build empties dist
node --experimental-strip-types --no-warnings tools/preview/make.ts
```

In a Claude Code cloud session Chrome is already installed where Playwright does not look. Run
the browser checks with `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium npm run e2e`.

## Map

- `apps/web/src/App.tsx`: opens the try-on screen, or the bench or the 3D showroom when the
  address asks (`#bench`, `#showroom`). With no wheel pictures in the build it opens the bench.
- `apps/web/src/room/`: the try-on screen. `Room.tsx` is the screen, and knows what is said and
  pressed at each point; `Stage.tsx` the bike in its photo, before and after with the line between;
  `LineUp.tsx` the row of wheels; `Facts.tsx` the name and numbers under it. `AllWheels.tsx`,
  `Details.tsx`, `BikeSheet.tsx`, `WhichBike.tsx` and `TakeAway.tsx` are its sheets.
  - With no page in them: `arrange.ts` says where everything goes on a screen of any size, `place.ts`
    where the bike is in its photo, `row.ts` which wheels stand in the row and how far apart, `words.ts`
    what is said of a wheel.
  - `workshop.ts` puts wheels on the bike before they are asked for, the one in the middle first;
    `useRow.ts` keeps which that is, and which are being tried while the bike's own are looked at;
    `memory.ts` is what this browser keeps between visits; `picture.ts` the picture to keep, and `hand.ts`
    the way it is handed to the phone.
  - `cutout.ts` cuts the bike's own wheel out of its photo for the row; `changed.ts` keeps of a new wheel's
    picture only what it changes, so that it never covers the bike's other wheel.
- `apps/web/src/tryon/useBike.ts`: the bike in the photo, shared by the try-on screen and the
  bench: opened, read, traced and named.
- `apps/web/src/TryOn.tsx`, `apps/web/src/tryon/`: the bench, with every wheel, tyre and depth to
  try. `photo.ts` takes a photo in; `bike.worker.ts` does the slow work off the page's thread
  (reading, tracing, taking the old wheels out) and `work.ts` talks to it; `segmenter.ts` runs the
  model; `pictures.ts` lists the wheels there are pictures of; `PhotoView.tsx` draws the result;
  `study.ts` is the form a sample's tracing is kept in. `tyres.ts` decides which tyre a wheel is
  shown on and what is said of it; `WheelStrip.tsx` and `WheelFacts.tsx` are the Wheels tab,
  `TyrePanel.tsx` and `TyreGauge.tsx` (the tyre end-on, between the frame's limits) the Tyres tab.
- `apps/web/public/models/`: the segmentation model, with its licence and what was changed.
- `packages/core/src/{locate,field,trace,read,measure,shape}.ts`: the ruler for real photos.
  `read.ts` says how the steps fit together; `measure.ts` says which ruler gives millimetres.
- `packages/core/src/angled.ts`: the wheels of a photo taken from an angle, with the model's help,
  where the reader above finds nothing.
- `packages/core/src/{plane,segment,front,gaps,print,beside,outline,study}.ts`: what stands in front
  of the wheels. `plane.ts` carries millimetres to the photo; `segment.ts` asks the model; `front.ts`
  finds each part of the bike, `gaps.ts` anything else that breaks a wheel's ring (a flower, a
  post), which `print.ts` tells from what is printed on the rim; `beside.ts` traces the frame past
  each tyre; `outline.ts` sharpens the wheels; `study.ts` is the order they run in.
- `packages/core/src/swap.ts`: the old wheel out, the maker's in, in the photo's light. `spokes.ts`
  finds the old spokes from the holes in the old rim, and the valve between them.
- `packages/core/src/tyre.ts`: the photo's own tyre drawn wider, lower, tan-walled or knobbly.
- `packages/core/src/ground.ts`: whether a picture is on one flat colour, as a bike cut out by its maker is.
  What is behind its wheels is known then, and `swap.ts`, `tyre.ts` and `front.ts` use it. No photo anybody
  took has one. `whole.ts`: one of the bike's own wheels by itself, with the fork gone from in front of it.
- `packages/core/src/rim.ts`: the rider's own rim made deeper or shallower.
- `packages/core/scripts/real-photos.ts`: holds the ruler to real photos kept outside git.
- `packages/core/src/{ruler,morph,find,rings,image}.ts`: the first ruler and morph, ported from
  the prototype and checked against it bit for bit. Generated photos only.
- `packages/core/src/skeleton.ts`: geometry chart in, points out.
- `tools/photos/as-app.ts`: a photo read from a script exactly as the app reads it.
- `packages/core/test/`: unit checks; `support/scene.ts` is a drawn bike with every part known;
  `reader/` holds the new ruler to generated photos with no taps, `finder/` the first one.
- `packages/catalogue/src/{bikes,wheelsets,groupsets,builds}.ts`: real bikes and parts, as sourced
  numbers; `builds.ts` is the wheels and tyres each pictured bike is sold with. `sourced.ts` is the rule
  every number follows. To add a bike, add its chart's rows and
  the page they were read on; the check holds the chart against its own wheelbase. To add a wheel,
  add its numbers there, the tyre sizes its maker gives among them, and its side-on picture to
  `tools/photos/sources.json`; build it, then look at it on every sample.
- `packages/catalogue/test/`: the data check.
- `apps/web/src/ui/`: the tray's controls and the ruler you drag, shared by both screens.
- `apps/web/src/Showroom.tsx`, `apps/web/src/showroom/`: the 3D showroom. `spec.ts` is what a
  bike is, as numbers; `parts/` has one builder per part family; `bike.ts` assembles them;
  `stage.ts` is the renderer and camera; `readouts.ts` every number and sentence beside the bike.
- `apps/web/src/photo/`, `apps/web/src/ui/PhotoStage.tsx`: the makers' photo view inside the
  showroom.
- `tools/photos/`: fetches makers' photos (`build.py`, `sources.json`) and cuts them out
  (`layers.py`), in Python with OpenCV. `studio.ts` lays out the makers' bikes for the try-on screen, with
  their own shadows taken out; `samples.ts` traces those and the riders' photos beforehand, and has to be run
  again after a change to the tracing. `samples-list.ts` says which there are, and in what order: the first
  is the one the app opens on.
- `tools/preview/`: `make.ts` packs the app for the founder's private preview. `host.js` runs before
  the app there, and lends it the site's own ways of keeping its notes and saving a picture.
- `apps/web/e2e/`: `room.spec.ts` drives the try-on screen on drawings, `tryon.spec.ts` the
  bench, `showroom.spec.ts` the showroom. `drawings.ts` draws the photos and `photos.ts` the
  stand-in wheels, told apart by colour. None uses a rider's or a maker's photo. `?photos` in the
  address makes a build without pictures look for them, which is how the stand-ins are handed over.
