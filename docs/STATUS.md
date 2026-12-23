# Status

Updated 23 December 2026.

## Where the build stands

**The app opens on a photo of a bike and puts real wheels on it.** Pick a wheel and the maker's
own picture of that wheel goes onto the bike: rim, lettering, spokes and hub, at its published
depth, behind the fork, the stays and the chain, in the photo's own light. The photo is measured
by its own wheels, so all of it is to scale, and it never leaves the rider's device.

How it came to this, over 22 and 23 December 2026:

- The founder found a 3D showroom of generic bikes short of the real thing, makers' studio photos
  with parts swapped in too static, and a 3D bike made from one maker photo wrong on its far side.
- The founder then asked whether this was worth building when anyone can mock up a bike with an
  AI image tool. The answer given, and agreed: the parts worth building are the measured ones,
  on the rider's own photo. See "The 3D trial, and the question it raised".
- The first photo screen took that too narrowly. A named wheel changed only how deep the rider's
  own rims were drawn. The founder, 23 December: "it actually does not switch to those wheels.
  It's only like putting it deeper or thinner. Which mitigates the whole point of doing this.
  Which is understanding what different wheel brands and models will look like on the user's
  bike." And of the photo tips, the frame size and the tyre: "nothing happens. So I don't get
  what the point of this is."
- So a wheel is now offered only if there is a picture of it to put on, and every control on a
  main tab changes the picture. What only feeds the measuring sits behind the Measure tab, which
  says what it is for.

### Built

1. **The photo screen** (`apps/web/src/TryOn.tsx`: the first screen).
   - Wheels: every wheel there is a picture of, as picture cards, by maker. Picking one puts it
     on both wheels. Its depth, widths and weight are given beside the rider's own depth, with a
     link to where they were read. Over 65 mm is flagged against the UCI's road-race limit, and a
     tyre outside the maker's published range is flagged if the rider has given one: a conflict
     or nothing, never "fits".
   - Depth: the rider's own rims, redrawn from 20 to 90 mm as a ruler is dragged, with the three
     real wheels nearest that depth a tap away.
   - Photo: take or choose one, or open a sample. A build opens on a sample: a rider's own photo
     where the build carries one (only the private preview does), the drawn bike where not.
   - Measure: the photo as taken, with the rings the ruler found, what they read and which ruler
     gave the scale. The bike, its size and its tyre can be named here, which steadies the scale.
     Where two wheels cannot be made out, the rider taps each one.
   - Compare: press and hold the photo, or the button over it, to see it as taken.
2. **The ruler for real photos** (`packages/core`: `locate`, `field`, `trace`, `read`, `measure`,
   `shape`). A wheel is read as an ellipse at any slant, and each ring keeps its own centre.
   - Every edge votes for where a circle's centre would be: that finds the wheels.
   - Every ring of a wheel is the same ellipse at a different size, so one rule says which way
     all their edges face. Fitting it gives the wheel's centre and shape without knowing which
     ring is which.
   - Each ring is then followed round on its own. The outermost is the tyre; the innermost that
     darkens going outward is the rim's inner edge; fainter rings between may be the line where
     tyre meets rim, and which one is settled with the bike's other wheel.
   - Millimetres come from that line where both wheels show it and agree (317 mm from the hub on
     a 700c wheel), else from one wheel's, else from the tyre's size if given, else from a typical
     tyre. A named bike's chart wheelbase checks the choice and, if nothing agrees, sets the scale.
3. **Tracing the bike in front of its wheels** (`packages/core`: `segment`, `front`, `outline`,
   `study`; run by `apps/web/src/tryon/bike.worker.ts`). A small open segmentation model
   (MobileSAM, 19 MB, in `apps/web/public/models`) runs on the rider's device and answers "what
   thing is at this point?".
   - It is pointed by geometry: every bike has its bottom bracket about 400 mm ahead of the rear
     hub and its fork leaning back from the front one, and the ruler says how big and where.
   - No answer is believed until it looks like the part: a fork blade is a straight thing of
     steady width from hub to crown. Straight parts are then redrawn from their own two edges.
   - It finds the fork, the seat stay and chainstay, the chainring and crank, the cassette, the
     derailleur and both runs of chain (which are too thin for the model and are looked for as
     straight lines off the chainring), and which way the bike faces.
   - It also sharpens the wheels' outlines: it sees rim and tyre as one dark ring whatever is
     behind them, and the photo's own edges beside that ring then give the numbers.
   - The model draws nothing and moves nothing. It only says which pixels are what.
4. **The wheel swap** (`packages/core/src/swap.ts`). The rider's rim, spokes, valve and lettering
   come out; the maker's picture goes in, in the same slanted ellipse, its outer edge where the
   rider's tyre meets the rim and its inner edge at the published depth. The studio's blacks and
   whites are carried to what black and white came out as on the old rim, and the old rim's light
   is laid on the new one. Whatever stands in front, and everything outside the rim, stays as
   photographed.
5. **The rim change** (`packages/core/src/rim.ts`), behind the Depth tab. The band between the
   rim's inner edge and the line where tyre meets rim is unrolled once and redrawn at any depth.
   It now keeps what stands in front of the wheel still, by the same tracing.
6. **27 real wheels.** `tools/photos` fetches each maker's own side-on picture, lifts the wheel
   off its backdrop and measures its rim: ENVE (6), Zipp (11), Scope (4), Reserve (3), Campagnolo
   (2) and Roval (1). Three are gravel wheels. The pictures are the makers' and are not in the
   repository.
7. **The first ruler, in TypeScript** (`packages/core`: `find`, `rings`, `ruler`, `morph`). The
   prototype's measuring, wheel finder and rim-depth morph, ported with no page code. It gives
   the prototype's answers to the last bit on every function. This was the brief's M0. It reads
   generated photos and is no longer what the app uses.
8. **The skeleton** (`packages/core/src/skeleton.ts`). A geometry chart in, the frame's points
   out: axles, bottom bracket, head tube, seat tube, and where spacers and a stem put the bar. It
   takes a chart's head tube length or its fork length, whichever the chart prints.
9. **The catalogue** (`packages/catalogue`). Real bikes and parts as numbers, each with the page
   it was read on, the day, whose number it is, and how it was read.
   - Six bikes, every size: Cervélo S5, Canyon Aeroad CFR, Specialized S-Works Tarmac SL9 and
     SL8, Specialized S-Works Crux 5, Canyon Grail CFR.
   - 27 wheelsets from ENVE, Zipp, Scope, Reserve, Campagnolo and Roval. 21 of them were read
     from the makers' own pages on 23 December.
   - Four groupsets: Shimano Dura-Ace R9200, Campagnolo Super Record 13, SRAM Red AXS, SRAM Red
     XPLR AXS, with every chainring pairing and cassette read.
10. **The 3D showroom** (`apps/web/src/Showroom.tsx`, reached from the Photo tab). One bike in 3D on a dark polished floor or in a white studio,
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

11. **The makers' photo view**, inside the 3D showroom. A maker's own studio photo of a bike with another maker's wheels put in
    at true scale: the rims and spokes are lifted out of the bike photo, the new wheels' photos
    go in behind, and the bike's own frame, tyres, chain, cassette and rotors stay in front.

- Bikes: Cervélo S5, Canyon Aeroad CFR, Canyon Grail CFR. Wheels: ENVE SES 4.5 Pro, SES 6.7
  Pro and G SES 6.7 Pro, Scope Artech 4 and 6, Zipp 303 XPLR SW.
- `tools/photos` fetches and cuts the photos. The makers' photos are not in the repository
  and are not deployed: a build without them has no photo view.
- Each bike photo is measured by its own wheels. Its scale is set from the maker's wheelbase
  chart, and a wheel is drawn so its rim is as deep as its maker publishes.

12. **Checks.** Format, lint and types; unit checks; the wheel finder on generated photos; the
    catalogue's data check; the app driven in Chrome at phone and desktop sizes, served with its
    live headers. GitHub runs them on every push (`.github/workflows/checks.yml`).

### Not built

- **Tyres on a photo**: their width, and black or tan walls. Naming a tyre feeds the measuring
  only, and the app says so.
- Every other part on a photo: handlebars, saddles, groupsets, cages, pedals.
- A different wheel front and rear.
- Nudging the rings by hand, a camera guide, pinning looks to flick between, saving and sharing.
- Photoreal "Develop" renders and accounts.
- Any maker's own shapes or logos in the 3D showroom.

## What the checks measured

- **The port matches the prototype exactly.** Every function, all six test photos, pixel for
  pixel and number for number.
- **The new ruler on nine generated photos, with no taps**: the six below and three squeezed at
  a slant (20, 25 and 28 degrees off square). Tyre edge within 0.14 px, the wheel's shape within
  0.0006, the wheelbase within 0.28%, the centre within 1.1 px. Rim depth within 3.8 mm of the
  drawing's nominal 45: the sample is drawn with light lines 2 mm wide along the rim's edges, and
  the ruler reads to one side or the other of them.
- **Each step of the new ruler** on drawn rings with known answers: where the wheels are, a
  wheel's centre and shape from which way its edges face, rings told from straight lines, a ring
  off-centre read as off-centre.
- **The rim change** on a slanted wheel whose two rings do not share a centre: the photo's own
  depth changes no pixel; nothing outside the line where tyre meets rim is written at any depth;
  a deeper or shallower rim's inner edge lands where asked all the way round; something marked
  as in front is kept to the pixel and not smeared round the rim.
- **Tracing and the wheel swap** on a drawn bike whose every part is known to the pixel, facing
  either way, with a stand-in for the model that answers by colour: every part is found; over
  94% of what stands in front of each rim is kept and under 2% of what does not; a first reading
  put 9 px wrong is put right to within 1; a new rim ends where its published depth says at 30,
  48 and 80 mm; what is in front, and everything outside the rim, is the photo's own to the
  pixel; the old spokes and lettering are gone; a black rim takes the photo's black and a red one
  stays red.
- **The photo screen in Chrome** at 390 by 760, 390 by 664, 360 by 640 and 1280 by 800, with the
  real model running in the page, on the drawn sample and on drawings handed over as a rider's
  photo: picking a wheel puts its picture on both wheels, behind the fork, and changes nothing
  above them by a pixel; no wheel is offered without a picture; every control stays on screen;
  pressing the photo shows it as taken; a slanted drawing is read to 20 degrees, 1% on wheelbase
  and 4 mm on rims; a picture with no bike asks for taps; and while a photo is measured, traced
  and given a wheel, the page fetches only this site's own files and hands over nothing.
- **The makers' wheel pictures against their published depths.** Read off the pictures, the 21 new
  wheels come out 0.2 to 5 mm deeper than published, most by 1 to 4: a wheel photographed from
  close looks a little deeper than it is. The app draws each at its published depth.
- **The first wheel finder on six generated photos** (plain wall, garage door, brick, dark wall, 2.5%
  and 6% narrow, 4.5% short), from 16 fixed and 60 random pairs of taps each, up to 12% of the
  hub distance off: all 462 fits within tolerance. Worst centre 0.72 px (limit 2), worst rim
  depth 2.03 mm (limit 2.5), worst wheelbase 0.30% (limit 1%). About 0.2 s a fit on a desktop.
- **The morph**: a morph to the current depth changes no pixel; pixels outside the wheels are
  untouched; the new inner edge lands within one pixel (worst seen 0.45).
- **The 3D showroom in Chrome** at 390 by 760, 390 by 664, 360 by 640, 844 by 390 and 1280 by 800:
  nothing scrolls, no control spills, every control changes the bike and its numbers, and the
  page asks no other site for anything.
- **The catalogue.** Every number has a source address, a read date under twelve months old and
  a unit. Each geometry chart is checked against itself: stack, reach, head angle, fork offset,
  chainstay and bottom-bracket drop fix the wheelbase, and the chart prints the wheelbase too.
  Of the 26 sizes whose maker prints a fork offset, 25 draw within 1 mm of the chart's
  wheelbase. The other, the Crux 5 in size 49, draws 2 mm short: there the chart's own numbers
  disagree, and the app shows both. Canyon's 14 sizes match by construction, because their fork
  offset is worked out from the wheelbase, so this check says nothing about them.
- **Makers' studio photos agree with published numbers** (the cutting tool's own measuring, not
  the ruler above). Read by its wheels alone, Cervélo's S5 photo gives
  a 981 mm wheelbase against the chart's 982 for size 56, and rims 63.4 and 56.5 mm deep against
  the 64 and 57 their maker publishes. Canyon's Aeroad photo gives 55.6 mm rims against 55, and
  the Grail's 50.2 against 50.
- **The frames clear their tyres.** On every frame and size, with the widest tyre on offer, the
  seat tube and the fork crown are drawn 6 mm clear of the tyre.

## Real photos: what the ruler read

Five photos from the founder, kept out of the repository (`.cache/real-photos`, with what each
should read). `npm run ruler` reads them and draws the rings it found on a copy of each. The
brief's test for M1 is rim depth within 3 mm of the maker's figure and wheelbase within 1%, on
twelve photos. These are five, shrunk by the app they were sent through to about 1,500 and 1,900
pixels wide.

As the app reads them, knowing nothing about the bike or its tyres: its first reading, then after
the closer look with the segmentation model.

| Photo                                                  | Maker's | First reading | After the closer look | Wheelbase | Chart |
| ------------------------------------------------------ | ------- | ------------- | --------------------- | --------- | ----- |
| Road bike on a pale wall, 19° off square               | 55, 49  | 55.2, 49.0    | 55.5, 50.4            | 971       | 973   |
| Road bike indoors, dark floor, front wheel turned, 31° | 55, 49  | 54.9, 48.3    | 58.4, 51.0            | 957       | 973   |
| Road bike on grass against a pole, 23°                 | 55, 49  | 54.8, 52.2    | 55.9, 51.4            | 970       | 973   |
| Gravel bike, black rims on a dark wall, 26°            | 67, 60  | 65.4, 65.0    | 64.5, 59.7            | 1016      | 1034  |
| Road bike from three-quarters, cropped                 |         | none          | as it should          |           |       |

Seven of the eight rims are within 3 mm of the maker's figure after the closer look, and the
eighth is 3.4 mm out; the worst was 5.0 before it. The wheelbase is within 1% on two of the four
and 1.7 and 1.8% short on the others. So three of the five meet both of the brief's targets, as
before. Every part in front of the wheels was found on all four, with no taps.

What this does and does not show:

- The first finder, checked only on generated photos, fell back to a guess on every wheel of
  these, with wheelbases up to 9% out.
- None of these photos is square-on. They were taken from 19 to 31 degrees to one side, of
  bikes leaning on walls. The brief asked for a retake past 15 degrees; real photos are like
  these, so the ruler reads them and says how far off square each is.
- **Which line is where the tyre meets the rim is still the weak point.** On the indoor photo the
  closer look settles on a line 4 mm outside the real one, on both wheels, and reads worse for it.
- Five photos of two bikes with one make of wheel are too few to trust thresholds set on them.

## Known limits

Found while building.

The photo screen and the new ruler:

- **Hard photos read a few millimetres out**: see the section above. Black rims on a dark wall,
  grass over the tyres, and a floor as dark as the tyre are the hard cases. The app says "about"
  beside a rider's own rim depth.
- **A sheen on the tyre's wall can pass for the line where tyre meets rim.** It sits a few
  millimetres outside the real line and makes the rims read deeper. Two wheels agreeing does not
  rule it out. Naming the bike does, through its wheelbase.
- **A tyre's height is known only roughly from its size.** The rule used (a tyre is as tall as
  it is wide, 4% wider than its label) fits the one road tyre checked and not the gravel bike's,
  whose tyres read between 42 and 49 mm tall, from one reading to the next, against a labelled 55 mm.
- **The tyre is taken to be the outermost clear ring.** A mudguard, or a tyre's shadow on a
  wall, could be taken for it. Not seen yet, not ruled out.
- **A photo taken from very close** draws the nearer wheel much bigger (15% in the indoor
  photo). The wheelbase is put right for that only roughly.
- **700c wheels only.** A 650b wheel needs its own figure for the line where tyre meets rim.
- **Which way the bike faces is told from its chainstay**, checked on drawings facing both ways.
  No real photo of a bike's left side has been tried.
- **On the Depth tab, the rider's own lettering stretches with the rim**, as in the prototype.
- **A shallower rim shows a ring the photo never showed.** It is filled by folding what lies just
  inside the old rim outward. On a plain wall or grass this does not show; a pattern would.
- **A scrap of an old spoke or valve can be left behind** where it lay on something like it, such
  as pale grass or a drawer's edge. Where a brake rotor is seen through the wheel it is the
  rider's own, partly painted over by the new wheel's picture where that has a rotor of its own.
- **Some makers show one wheel only.** Where there is no side-on picture of both, one stands in
  for the other at the other's depth: Zipp 303 S, 303 Firecrest, 303 SW and 303 XPLR SW, all Scope
  and all Reserve wheels. Scope's are seen from the brake side, with a rotor.
- **Bars, a brake or a seat tube over the tyre** are not traced. That does not matter while tyres
  are left as they are, and will when they change.
- **Reading and tracing a photo took 13 to 14 seconds** in a desktop Chrome kept to one thread,
  once per photo; each wheel after that goes on in about a fifth of a second. It has not been
  timed on a phone. The first photo also fetches 19 MB of model and 15 MB of runtime (4 MB
  packed). The page stays usable meanwhile: the work is off its main thread.
- **The first screen of a build with no photos is the drawn sample bike**, which the founder
  called cartoonish. The private preview opens on the founder's own photos instead.
- The wheel swap has been looked at on four real photos and about a dozen wheels, at desktop and
  phone sizes, not on a phone. Every pairing should be looked at before it is shown to strangers.

The 3D showroom, the makers' photo view and the first ruler. The first three are the
prototype's too, since the port matches it.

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
- MobileSAM, an open segmentation model (Apache 2.0), run on the device with ONNX Runtime Web
  (MIT). Neither sends anything anywhere. The model's files are in the repository, made smaller by
  `tools/segmenter/shrink.py`, and each travels inside a WebAssembly file, because the private
  preview's host serves no `.onnx`. The site's rules now let the page run compiled code of its own.
- A wheel is offered only where the build carries a picture of it. A build from the repository
  alone carries none, so it opens on the Depth tab with no Wheels tab.
- `@napi-rs/canvas`, for development only, to draw test photos without a browser.
- Fonts are self-hosted. The site's headers forbid the page from connecting to any other site.
- The page is marked `noindex` until launch, since the name is a working title.
- The showroom opens in chrome, the finish that shows the lighting best, on the sample frame.
- Moving onto another bike picks the size that puts the bar nearest where it was.
- A gravel frame offers 35 to 50 mm tyres, a road frame 25 to 35.
- The Tarmac SL9 is in beside the SL8: it replaced the SL8 in June 2026. The Crux is the Crux 5.

## Waiting on the founder

1. **More photos, and the files as the camera made them.** The brief asks for twelve: both
   bikes, drive side, different light and backgrounds, three deliberately off-square. Five have
   come, shrunk in sending to about a sixth of a phone photo's pixels. More pixels are more
   millimetres, and other bikes and wheels would show whether the ruler's thresholds hold.
2. **What each photo shows**: which wheels and tyres were on each bike. The gravel bike's tyres
   read 42 to 49 mm tall against a labelled 55 mm.
3. **The founder's photos in the private preview.** Three of the five open the private preview
   as samples (not the one taken indoors). They are not in the repository. Say if they should
   come out.
4. **Makers' permission before anything public.** The founder approved fetching makers' photos
   for the private preview. They are the makers' property. A public launch needs each maker's
   permission, or a dealer or affiliate agreement that covers its images.
5. **The repository is public.** Makers' and riders' photos are kept out of it. The brief names
   the founder and sets out the business plan, so no copy of it has been added either. Say
   whether to make the repository private.
6. **More makers' wheels.** DT Swiss, Cadex and Bontrager keep their pictures on hosts this
   environment does not allow (`d2a13k6araex7u.cloudfront.net`, `images2.giant-bicycles.com`,
   `media.trekbikes.com`). Shimano's site refuses automated visits, and was left alone.
7. **Netlify.** Nothing has been deployed. A deploy from the repository would open on the drawn
   sample bike.
8. **From the brief, still open:** the name, the monthly spend cap for Develop, where saved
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
checking its work. **The founder agreed on 22 December 2026**, and the first screen was rebuilt
around the rider's own photo the same day.

## Next

Suggested order, for the founder to confirm or change.

1. **Tyres on the photo**: width, and black or tan walls. It needs bars, brake and seat tube
   traced where they cross the tyre.
2. **A different wheel front and rear**, and two looks side by side.
3. **Save and share the picture.**
4. **Steady the ruler**, with more real photos: which line is where tyre meets rim, and the
   wheelbase for a camera that stood close.
5. **Try it on a real phone**, and shorten the wait on the first photo.
6. **More wheels**, gravel ones above all: only three so far.
7. **Handlebars and cockpits, then groupsets**, on the photo. A crank or bar is not flat to the
   camera the way a wheel is, so these are harder than wheels and may need a paid image service
   ("Develop" in the brief): that needs the founder's say-so, a key and a spend cap.
8. **Read the first catalogue entries again from the makers' pages**: bikes, groupsets and six
   wheels are still from search extracts.
