# Status

Updated 22 December 2026.

## Where the build stands

On 22 December the founder changed the direction while the first milestone was being built: the
look must be a showroom for a high-end car, the interface polished and modern, in Bonk's design
language, with nothing cartoonish, and the bike shown as a 3D model so riders can see it with
different components. The build brief was written before that, for a photo-first plan (M0 to M6).
Its rules still hold. Its milestones need to be cut again with the founder: see Next.

Later the same day the founder looked at the first showroom and asked for: a white backdrop as an
option; sizes 44, 49, 50, 52 and 56; named wheelsets with their rim widths and decals; groupsets;
bar width and a one-piece cockpit; the missing part of the handlebar; real bikes; front and rear
views nearly head on. All of that is built, with the limits listed below. The founder also said
licensed 3D models are not to be had, and asked how "use my bike" should work: see Next.

Then, seeing that named bikes and wheels were drawn in generic shapes with plain lettering, the
founder said: use the real designs and visuals. Apart from geometry and fit, the whole goal is
how real products look on your bike, or on a bike you have not bought yet. Asked how, the founder
chose: start from a photo with parts swapped in; fetch the makers' own photos for the private
preview, bikes first; and let riders photograph their own bike. The first of these is built: see
the photo view below. A rider's own photo is not built yet.

### Built

1. **The photo ruler, in TypeScript** (`packages/core`). The prototype's measuring, wheel finder
   and rim-depth morph, ported with no page code. It gives the prototype's answers to the last
   bit on every function. This was the brief's M0.
2. **The skeleton** (`packages/core/src/skeleton.ts`). A geometry chart in, the frame's points
   out: axles, bottom bracket, head tube, seat tube, and where spacers and a stem put the bar. It
   takes a chart's head tube length or its fork length, whichever the chart prints.
3. **The catalogue** (`packages/catalogue`). Real bikes and parts as numbers, each with the page
   it was read on, the day, whose number it is, and how it was read.
   - Six bikes, every size: Cervélo S5, Canyon Aeroad CFR, Specialized S-Works Tarmac SL9 and
     SL8, Specialized S-Works Crux 5, Canyon Grail CFR.
   - Ten wheelsets: ENVE SES 4.5 Pro, SES 6.7 Pro and G SES 6.7 Pro; Zipp 303 S, 303 Firecrest
     and 303 XPLR SW; Scope Artech 2, 4, 6 and 4.G.
   - Four groupsets: Shimano Dura-Ace R9200, Campagnolo Super Record 13, SRAM Red AXS, SRAM Red
     XPLR AXS, with every chainring pairing and cassette read.
4. **The showroom** (`apps/web`). One bike in 3D on a dark polished floor or in a white studio,
   with a tray of seven tabs:
   - Bike: the sample frame or a real bike, and its size. A real bike is drawn as one of three
     generic frames of this app's own (aero road, all-round road, gravel) on the maker's
     published geometry. Stack, reach and wheelbase are read back, the drawing's wheelbase beside
     the chart's.
   - Wheels: a named wheelset, with its maker's depths, widths, spoke counts and weight, and its
     name set on the rim in the app's own lettering; or a plain rim of any depth from 20 to 90
     mm, front and rear together or apart. Tyre width; black or tan sidewalls. A tyre narrower or
     wider than the rim's maker lists, or wider than the frame's maker gives room for, is flagged
     as a conflict between published numbers. A rim over 65 mm is flagged against the UCI's
     road-race limit, on road frames and road wheels.
   - Gears: a named groupset with its chainrings and cassettes, one ring or two, a front
     derailleur where there are two; or a plain two-ring set.
   - Cockpit: spacers, stem length, stem angle, bar width, and a stem and bar or a one-piece bar.
     The bar's move is read back in millimetres, labelled a preview and not a bike fit.
   - Saddle: height, how much post shows, cover colour.
   - Extras: one or two bottle cages, 500 or 750 ml bottles. In the side view a clash with the
     top tube or the other bottle is flagged.
   - Colour: six frame finishes, six bar tapes, and the room: showroom or white studio.
   - Views: side, three-quarter, front and rear, the last two all but head on; the camera goes to
     the part being changed.
   - Sources: a sheet listing every published number on the bike shown, the page it was read on
     and the day.
5. **The photo view.** A maker's own studio photo of a bike with another maker's wheels put in
   at true scale: the rims and spokes are lifted out of the bike photo, the new wheels' photos
   go in behind, and the bike's own frame, tyres, chain, cassette and rotors stay in front.
   - Bikes: Cervélo S5, Canyon Aeroad CFR, Canyon Grail CFR. Wheels: ENVE SES 4.5 Pro, SES 6.7
     Pro and G SES 6.7 Pro, Scope Artech 4 and 6, Zipp 303 XPLR SW.
   - `tools/photos` fetches and cuts the photos. The makers' photos are not in the repository
     and are not deployed: a build without them has no photo view.
   - Each bike photo is measured by its own wheels. Its scale is set from the maker's wheelbase
     chart, and a wheel is drawn so its rim is as deep as its maker publishes.
6. **Checks.** Format, lint and types; unit checks; the wheel finder on generated photos; the
   catalogue's data check; the app driven in Chrome at phone and desktop sizes, served with its
   live headers. GitHub runs them on every push (`.github/workflows/checks.yml`).

### Not built

- Using a rider's own photo in the app. The ruler exists in the core; the app has no photo flow
  yet. A working 2D try-on on the prototype's flat sample bike is in git history (the commit
  "Add an app shell with the prototype's 2D try-on on the sample bike").
- Any maker's own shapes or logos. A named bike is a generic frame on the maker's geometry; a
  named wheelset is a plain rim of the maker's dimensions, lettered in the app's own type.
- Photoreal "Develop" renders, accounts, saving and sharing.

## What the checks measured

- **The port matches the prototype exactly.** Every function, all six test photos, pixel for
  pixel and number for number.
- **The wheel finder on six generated photos** (plain wall, garage door, brick, dark wall, 2.5%
  and 6% narrow, 4.5% short), from 16 fixed and 60 random pairs of taps each, up to 12% of the
  hub distance off: all 462 fits within tolerance. Worst centre 0.72 px (limit 2), worst rim
  depth 2.03 mm (limit 2.5), worst wheelbase 0.30% (limit 1%). About 0.2 s a fit on a desktop.
- **The morph**: a morph to the current depth changes no pixel; pixels outside the wheels are
  untouched; the new inner edge lands within one pixel (worst seen 0.45).
- **The showroom in Chrome** at 390 by 760, 390 by 664, 360 by 640, 844 by 390 and 1280 by 800:
  nothing scrolls, no control spills, every control changes the bike and its numbers, and the
  page asks no other site for anything.
- **The catalogue.** Every number has a source address, a read date under twelve months old and
  a unit. Each geometry chart is checked against itself: stack, reach, head angle, fork offset,
  chainstay and bottom-bracket drop fix the wheelbase, and the chart prints the wheelbase too.
  Of the 26 sizes whose maker prints a fork offset, 25 draw within 1 mm of the chart's
  wheelbase. The other, the Crux 5 in size 49, draws 2 mm short: there the chart's own numbers
  disagree, and the app shows both. Canyon's 14 sizes match by construction, because their fork
  offset is worked out from the wheelbase, so this check says nothing about them.
- **Real photos agree with published numbers.** Read by its wheels alone, Cervélo's S5 photo gives
  a 981 mm wheelbase against the chart's 982 for size 56, and rims 63.4 and 56.5 mm deep against
  the 64 and 57 their maker publishes. Canyon's Aeroad photo gives 55.6 mm rims against 55, and
  the Grail's 50.2 against 50. These are the first real photos the ruler has been held to.
- **The frames clear their tyres.** On every frame and size, with the widest tyre on offer, the
  seat tube and the fork crown are drawn 6 mm clear of the tyre.

## Known limits

Found while building. The first three are the prototype's too, since the port matches it.

- **Shallow rims are misread by the photo ruler.** Under about 35 mm deep (with a 28 mm tyre) the
  rim's inner edge is taken for the rim's edge. The scale then reads 6 to 11% large. The finder
  says it is unsure, so the rider would be asked to place the rings by hand. Most stock alloy
  wheels are this shallow, so this matters before strangers use the photo flow.
- **A wall nearly as dark as the tyre defeats the finder.** With the tyre at brightness 23 of
  255, a wall at 44 or darker loses the tyre's edge and the wheelbase reads about 16% off.
- **On a dim wall (53 to 62) one to five fits in a hundred go wrong**, putting the front wheel
  about 19 px off. Every wrong fit seen was flagged unsure.
- These three are recorded as checks in `packages/core/test/finder/known-limits.test.ts`.
- **No real photo and no real phone has been tested.** Generated photos are easier than real
  ones. On a phone, add `?perf` to the address to see how long each frame takes.
- **The photo view's cut is automatic and not perfect.** Looked at closely: a few teeth of a
  chainring or a short run of chain can go missing where they cross a rim, a fragment of an old
  spoke can cling to a stay, and old spokes still show inside a brake rotor. A black frame over a
  black rim is told apart by where it enters and leaves the wheel, not by colour, so its edge
  there is approximate. Every bike and wheel pairing should be looked at before it is shown.
- **The photo view is side-on only, and shows one size**: the one the maker photographed. Tyres,
  cockpit, gears and colours do not change in it; those are drawn in 3D.
- **A wheel photo taken from close looks 1 to 3.5 mm deeper than its maker says.** The app draws
  the rim to the published depth where the cut leaves room, within 1.5 mm otherwise.
- **Specialized's bikes have no photos yet**: its product photos are on a host the build session
  cannot reach (`media.specialized.com`).
- **Every catalogue number is provisional.** The makers' sites cannot be opened from the build
  session, so each number was read from a search engine's extract of the page, twice, and the
  two reads agreed. None was read from the page itself. The Sources sheet marks them
  provisional. They need reading again from the pages before the app goes public: that needs
  the makers' sites allowed in the session's network settings, or someone reading them by hand.
  Where sources disagreed, the entry's note says so.
- **Canyon prints no fork offset.** For the Aeroad and the Grail it is worked out from the
  chart's own wheelbase, and labelled as worked out.
- **A named bike is not a model of that bike.** It is one of three generic frames on the maker's
  geometry. Its tube shapes, its fork and its cockpit are this app's, so it shows where the
  wheels, saddle and bars sit and how big parts are, not what the maker's frame looks like.
  Bar, stem, saddle height and crank start at ordinary values for the size, not the maker's
  build.
- **Rim lettering is not the makers' decals.** The name is set in the app's own type. ENVE's
  count of three a side was read; for Zipp and Scope the count and place were not, and two a
  side is this app's choice. Logos need the makers' permission.
- **Tyres are drawn as wide as their label**, whatever rim they are on. A wide rim does not yet
  widen the tyre.
- **The drivetrain is generic**: plain derailleurs and cranks, sized by the maker's tooth counts.
  There are no cables. White paint reads flatter than chrome or graphite.
- **The 317 mm rim-edge radius is still an assumption** (311 mm bead seat plus about 6 mm).
- **The prototype's own test files were not available.** Only its five app files were. The
  checks here were rebuilt from the brief's description of them.

## Choices made so far

Each can be changed.

- npm workspaces: `packages/core`, `packages/catalogue`, `packages/sample-bike`, `apps/web`.
  TypeScript 6.0, because the linter does not yet support 7.
- Vitest for unit checks, Playwright for the app in Chrome.
- three.js for the showroom. It sends nothing anywhere.
- `@napi-rs/canvas`, for development only, to draw test photos without a browser.
- Fonts are self-hosted. The site's headers forbid the page from connecting to any other site.
- The page is marked `noindex` until launch, since the name is a working title.
- The showroom opens in chrome, the finish that shows the lighting best, on the sample frame.
- Moving onto another bike picks the size that puts the bar nearest where it was.
- A gravel frame offers 35 to 50 mm tyres, a road frame 25 to 35.
- The Tarmac SL9 is in beside the SL8: it replaced the SL8 in June 2026. The Crux is the Crux 5.

## Waiting on the founder

1. **Direction.** Whether to stop the 3D bikes and return to the brief's try-on on the rider's
   own photo (recommended), or to keep going for 3D. See "The 3D trial, and the question it
   raised". Nothing else in Next should start until this is answered.
2. **Makers' permission before anything public.** The founder approved fetching makers' photos
   for the private preview. They are the makers' property. A public launch needs each maker's
   permission, or a dealer or affiliate agreement that covers its images.
3. **The repository is public.** Makers' photos are kept out of it. The brief names the founder
   and sets out the business plan, so no copy of it has been added either. Say whether to make
   the repository private.
4. **Real photos of the founder's own bikes**, side-on, location data removed: the brief asks
   for twelve, in different light and backgrounds, three deliberately off-square. The ruler has
   only been held to generated photos and makers' studio photos. Phone photos are the real test,
   and the brief's stop rule says to fix the ruler on them before building anything else.
5. **Reading the catalogue from the makers' own pages.** The makers' sites can now be reached
   from the "Fitting Room" environment, so this can be done on request.
6. **Netlify.** Nothing has been deployed. A deploy from the repository would have no photo view.
7. **From the brief, still open:** the name, the monthly spend cap for Develop, where saved
   photos live and for how long.

## The 3D trial, and the question it raised

After seeing the photo view the founder said a static image takes away from the idea: the bikes
need to be 3D, without going to the brands or the stores first. A trial tried the one route that
needs neither: a maker's side photo made solid (its own outline, a reasoned thickness, parted
round the wheels like a fork and stays) and worn by the 3D bike. Add `?relief` to the address and
pick the Cervélo S5.

**It does not hold up, and the founder said so.** It is one side of the bike shown on both. From
the non-drive side there is a second set of chainrings, chain, cassette and rear derailleur, the
brake rotors show on both sides of each wheel, and the down-tube logo reads backwards. From the
front the bar is a flat plate with one shifter and the saddle has no width. A side photo holds
none of this, and the handful of other angles a maker publishes would not supply it: a model
that is right from every side needs the maker's own 3D files or a scan of the bike itself. The
trial stays in the code behind its switch. Do not build on it.

The founder then asked the larger question: is this the best product to build, when anyone can
mock up their bike with an AI image tool, and what problem is truly worth solving? Searches on
22 December 2026 (search summaries, not every page read in full) found:

- General AI image tools already put a chosen wheel on a photo of a car, and tools sold for that
  exist. One published test reports a reference wheel copied closely. Nothing found promises the
  size of what is drawn, and such tools redraw the picture, so details outside the part can drift.
- Compatibility databases and build planners for bikes exist (Bike Matrix, Bikologi), and
  geometry comparison is well served (99 Spokes and several calculators).
- No bike tool was found that shows parts at true scale on a rider's own photo: the same result
  as the brief's own search. A search cannot prove absence.

The recommendation given to the founder: stop the 3D bikes and return to the brief. That is the
rider's own photo, measured by the ruler, changed only where the part changes, with conflicts
flagged from published numbers. The brief's own reading was that the defensible parts are the
measured ones: the ruler, the verified catalogue and the fit rules. An image model then becomes
the finishing step ("Develop" in the brief), painting the new part inside a mask with the ruler
checking its work. **The founder has not decided yet.**

## Next

The direction is open: see "Waiting on the founder". The order below assumes the founder
confirms the return to the rider's own photo.

1. **A rider's own photo.** Take or pick a side-on photo; the ruler measures it from its wheels;
   real wheels go in. On a photo with a background the frame has to be told from the wheel
   without a cut-out, which the maker photos did not need. Plan: change rim depth with the
   prototype's morph, re-skin the rim with the new wheel's photo, and keep the rider's own spokes
   and hub. The ruler's two known weaknesses (shallow rims, dark walls) need fixing against real
   photos first.
2. **More real looks**: Specialized's bikes, more wheelsets (ten more are researched, not yet
   added), and other parts in the photo view: tyres, saddles, cockpits.
3. **A cleaner cut**: the flaws listed under Known limits, and a second layer so spokes pass in
   front of the rotor.
4. **Read the catalogue from the makers' pages.**
5. **A paid image service to make the join seamless** ("Develop" in the brief), if wanted: it
   needs the founder's say-so, a key and a spend cap.
