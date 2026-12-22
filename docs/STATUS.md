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
how real products look on your bike, or on a bike you have not bought yet. **That is not built.**
What is built carries the makers' real numbers on this app's own shapes. See Next for the way to
real looks, and Waiting on the founder for what it needs.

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
5. **Checks.** Format, lint and types; unit checks; the wheel finder on generated photos; the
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

1. **The repository is public.** The brief names the founder and sets out the business plan, so
   no copy of it has been added. Say whether to add it as it is, add it with those parts left
   out, or make the repository private first.
2. **Real photos.** Three or four side-on photos of the founder's own bikes, location data
   removed, to build "use my bike" against. See Next.
3. **Reading the catalogue from the makers' own pages.** Either allow the makers' sites in the
   session's network settings, or check the Sources sheet by hand.
4. **Where real product images come from.** Real looks can only come from the makers' own
   photos and logos. They cannot be reached from the build session, and they belong to the
   makers. To decide: whether the build session may fetch them from the makers' sites for a
   private prototype, whether the founder sends them, or whether riders bring their own in the
   app. A public launch needs the makers' permission, or a dealer or affiliate agreement that
   covers their images.
5. **Netlify.** Nothing has been deployed. Say when to connect the repository.
6. **From the brief, still open:** the name, the monthly spend cap for Develop, where saved
   photos live and for how long.

## Next

Suggested order, for the founder to confirm or change.

1. **Real looks, from photos.** A photo is the one source of a real product's look that does not
   need a licensed 3D model.
   - A bike: the rider's own photo, or the maker's studio photo of a bike not yet bought. The
     photo ruler measures it from its wheels, so parts go onto it at true scale.
   - A wheelset: the maker's straight-on photo of the wheel, unrolled into a skin for the rim.
     The same skin goes on the 3D rim and onto the wheels in a photo, so decals and finish are
     the real ones.
   - The 3D showroom stays for what one photo cannot show: widths, the view from the front, and
     turning the bike round.
   - A paid image service could make the join seamless ("Develop" in the brief). It needs the
     founder's say-so, a key and a spend cap, and a check that it has not moved anything.
2. **Fix the ruler's two known weaknesses** (shallow rims, dark walls) against real photos.
3. **Read the catalogue from the makers' pages**, and add more bikes and parts.
