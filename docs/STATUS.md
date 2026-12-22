# Status

Updated 22 December 2026.

## Where the build stands

**The app opens on a photo of a bike, measured by its own wheels, with its rims made deeper or
shallower at true scale as a ruler is dragged.** That is the brief's own plan, and the founder
confirmed it on 22 December 2026 after a day of trying other routes:

- a 3D showroom of generic bikes, which the founder found short of the real thing;
- makers' own studio photos with other makers' wheels swapped in, which the founder found too
  static;
- a 3D bike made from one maker photo, which shows one side of the bike on both.

Each is still in the code and is described below. The question that settled it was the
founder's: is a visual configurator the best product, when anyone can mock up their bike with an
AI image tool? The answer given, and agreed: the parts worth building are the measured ones. See
"The 3D trial, and the question it raised".

The founder then sent five photos of their own two bikes, the first real photos of a rider's
bike the ruler has been held to. The first finder failed on all of them. The ruler was rebuilt
on them the same day: see "Real photos: what the ruler read".

### Built

1. **The photo screen** (`apps/web/src/TryOn.tsx`: the first screen). The brief's loop of photo,
   ruler, try, compare.
   - Photo: take or choose one; it is read on the device and sent nowhere. A build opens on a
     sample: a rider's own photo where the build carries one (only the private preview does), the
     drawn sample bike where it does not.
   - Ruler: the wheels are found with no taps. The wheelbase, both rim depths and how far off
     square the camera stood are read back, with which ruler gave the scale. The rings found can
     be shown on the photo. Where two wheels cannot be made out, the rider taps each one.
   - Try: a ruler for rim depth, rear and front together or apart, 20 to 90 mm, redrawn as it is
     dragged; or a named wheelset, drawn as deep as its maker publishes. A rim over 65 mm is
     flagged against the UCI's road-race limit. With a tyre size given, a named rim's published
     tyre sizes are held against it: a conflict or none, never "fits".
   - Compare: press and hold the photo, or the button over it, to see it as taken.
   - Bike (optional): name the bike, its size and the tyre. The maker's wheelbase then checks
     the scale.
   - The photo is framed on the bike, so a small bike in a tall photo still fills the screen.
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
3. **The rim change on a real photo** (`packages/core/src/rim.ts`). The band between the rim's
   inner edge and the line where tyre meets rim is unrolled once and redrawn at any depth. A
   deeper rim covers the outer ends of the spokes and touches nothing else inside it; a shallower
   one eases the spokes outward. Nothing outside that line is written. It takes a mask of what
   stands in front of the wheel and keeps that as photographed; nothing makes such a mask yet.
4. **The first ruler, in TypeScript** (`packages/core`: `find`, `rings`, `ruler`, `morph`). The
   prototype's measuring, wheel finder and rim-depth morph, ported with no page code. It gives
   the prototype's answers to the last bit on every function. This was the brief's M0. It reads
   generated photos and is no longer what the app uses.
5. **The skeleton** (`packages/core/src/skeleton.ts`). A geometry chart in, the frame's points
   out: axles, bottom bracket, head tube, seat tube, and where spacers and a stem put the bar. It
   takes a chart's head tube length or its fork length, whichever the chart prints.
6. **The catalogue** (`packages/catalogue`). Real bikes and parts as numbers, each with the page
   it was read on, the day, whose number it is, and how it was read.
   - Six bikes, every size: Cervélo S5, Canyon Aeroad CFR, Specialized S-Works Tarmac SL9 and
     SL8, Specialized S-Works Crux 5, Canyon Grail CFR.
   - Ten wheelsets: ENVE SES 4.5 Pro, SES 6.7 Pro and G SES 6.7 Pro; Zipp 303 S, 303 Firecrest
     and 303 XPLR SW; Scope Artech 2, 4, 6 and 4.G.
   - Four groupsets: Shimano Dura-Ace R9200, Campagnolo Super Record 13, SRAM Red AXS, SRAM Red
     XPLR AXS, with every chainring pairing and cassette read.
7. **The 3D showroom** (`apps/web/src/Showroom.tsx`, reached from the Photo tab). One bike in 3D on a dark polished floor or in a white studio,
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
8. **The makers' photo view**, inside the 3D showroom. A maker's own studio photo of a bike with another maker's wheels put in
   at true scale: the rims and spokes are lifted out of the bike photo, the new wheels' photos
   go in behind, and the bike's own frame, tyres, chain, cassette and rotors stay in front.
   - Bikes: Cervélo S5, Canyon Aeroad CFR, Canyon Grail CFR. Wheels: ENVE SES 4.5 Pro, SES 6.7
     Pro and G SES 6.7 Pro, Scope Artech 4 and 6, Zipp 303 XPLR SW.
   - `tools/photos` fetches and cuts the photos. The makers' photos are not in the repository
     and are not deployed: a build without them has no photo view.
   - Each bike photo is measured by its own wheels. Its scale is set from the maker's wheelbase
     chart, and a wheel is drawn so its rim is as deep as its maker publishes.
9. **Checks.** Format, lint and types; unit checks; the wheel finder on generated photos; the
   catalogue's data check; the app driven in Chrome at phone and desktop sizes, served with its
   live headers. GitHub runs them on every push (`.github/workflows/checks.yml`).

### Not built

- A mask of what stands in front of a wheel. Without it a chain, a derailleur or a stay that
  crosses the rim is stretched with the rim. On the photos tried this shows little, because
  forks and stays run nearly straight out from the hub; a chain shows it most.
- Tyre width and sidewall colour on a photo (the brief's second morph and M2), and every part
  but rims: spacers, stem, bars, saddle, cages, pedals.
- A named wheel's own look on the rider's photo. A named wheelset changes the depth only; the
  lettering stays the rider's own wheels'.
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
- **The photo screen in Chrome** at 390 by 760, 390 by 664, 360 by 640 and 1280 by 800, on the
  drawn sample and on drawings handed over as a rider's photo: it opens measured; every control
  stays on screen; dragging the ruler deepens the rims and leaves the top of the picture the
  same to the pixel; pressing the photo shows it as taken; a slanted drawing is read to 20
  degrees, 1% on wheelbase and 4 mm on rims; a picture with no bike asks for taps; and after the
  page has loaded, handing it a photo makes no request to anywhere.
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

Knowing nothing about the bike or its tyres:

| Photo                                                  | Rims read, rear and front | Maker's | Wheelbase read | Chart | Scale from       |
| ------------------------------------------------------ | ------------------------- | ------- | -------------- | ----- | ---------------- |
| Road bike on a pale wall, 19° off square               | 55.2 and 49.0             | 55, 49  | 974            | 973   | rim edge         |
| Road bike indoors, dark floor, front wheel turned, 31° | 54.9 and 48.3             | 55, 49  | 964            | 973   | rim edge         |
| Road bike on grass against a pole, 27°                 | 54.8 and 52.2             | 55, 49  | 966            | 973   | a typical tyre   |
| Gravel bike, black rims on a dark wall, 30°            | 65.4 and 65.0             | 67, 60  | 1025           | 1034  | one wheel's edge |
| Road bike from three-quarters, cropped                 | no reading, as it should  |         |                |       |                  |

Three of the five meet both targets. The other two each miss on one rim, by 3.2 and 5.0 mm.
With the bike named, the grass photo reads 53.2 and 50.6 and meets both; the gravel bike reads
62.0 and 61.5.

What this does and does not show:

- The first finder, checked only on generated photos, fell back to a guess on every wheel of
  these, with wheelbases up to 9% out.
- None of these photos is square-on. They were taken from 19 to 31 degrees to one side, of
  bikes leaning on walls. The brief asked for a retake past 15 degrees; real photos are like
  these, so the ruler now reads them and says how far off square each is.
- **The readings are not steady yet on the three hard photos.** Shrinking the same photos to
  1,400 or 1,800 pixels moves a hard photo's rims by 5 mm or more, and one came out 20 mm wrong.
  The pale-wall photo holds within 1 mm at every size tried. The app reads at up to 2,800
  pixels and says when a rim was hard to follow, but it does not yet know when it is plainly
  wrong.
- Five photos of two bikes with one make of wheel are too few to trust thresholds set on them.

## Known limits

Found while building.

The photo screen and the new ruler:

- **Hard photos read several millimetres out, and unsteadily**: see the section above. Black
  rims on a dark wall, grass over the tyres, and a floor as dark as the tyre are the hard cases.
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
- **The bike is taken to face right**, the usual drive-side shot. The Ruler tab can turn it.
- **Lettering stretches with the rim**, as in the prototype. A chain or derailleur across the
  rim stretches too, until a mask is made.
- **A shallower rim shows a ring the photo never showed.** It is filled by stretching what is
  inside the rim outward, which bends anything that is not a spoke.
- **Reading a photo takes about a second on a desktop.** It has not been timed on a phone, and
  it holds the page still while it runs.
- **The first screen of a build with no photos is the drawn sample bike**, which the founder
  called cartoonish. The private preview opens on the founder's own photos instead.
- The rim change has been looked at on four photos at desktop and phone sizes, not on a phone.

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
6. **Reading the catalogue from the makers' own pages.** The makers' sites can now be reached
   from the "Fitting Room" environment, so this can be done on request.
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

1. **Steady the ruler on hard photos.** It needs more real photos first. Then: know when a
   reading is plainly wrong and say so; read each photo at two sizes and keep what agrees; put
   the wheelbase right for a camera that stood close.
2. **A mask of what stands in front of the wheel**, so a chain and derailleur stay as
   photographed. The rim change already takes one.
3. **Tyres on the photo**: width as a second morph, and black or tan walls.
4. **Let the rider nudge a ring** when the ruler puts it wrong.
5. **A named wheel's own look on the rider's photo**: the maker-photo cutting tool already lifts
   a wheel off its backdrop. It needs the mask, and the makers' permission for anything public.
6. **Other parts on the photo**, in the brief's order: spacers, stem, saddle, bars, cages, pedals.
7. **A paid image service to make a swapped part look real** ("Develop" in the brief), if wanted:
   it needs the founder's say-so, a key and a spend cap.
8. **Read the catalogue from the makers' pages.**
