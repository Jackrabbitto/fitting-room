# Status

Updated 22 December 2026.

## Where the build stands

On 22 December the founder changed the direction while the first milestone was being built: the
look must be a showroom for a high-end car, the interface polished and modern, in Bonk's design
language, with nothing cartoonish, and the bike shown as a 3D model so riders can see it with
different components. The build brief was written before that, for a photo-first plan (M0 to M6).
Its rules still hold. Its milestones need to be cut again with the founder: see Next.

### Built

1. **The photo ruler, in TypeScript** (`packages/core`). The prototype's measuring, wheel finder
   and rim-depth morph, ported with no page code. It gives the prototype's answers to the last
   bit on every function. This was the brief's M0.
2. **The skeleton** (`packages/core/src/skeleton.ts`). A geometry chart in, the frame's points
   out: axles, bottom bracket, head tube, seat tube, and where spacers and a stem put the bar.
3. **The showroom** (`apps/web`). One bike in 3D on a dark polished floor, with a tray of five
   tabs:
   - Wheels: rim depth front and rear, 20 to 90 mm, separately or together; tyre width; black or
     tan sidewalls. Each rim carries its own depth printed on it. A rim over 65 mm is flagged
     against the UCI's road-race limit.
   - Cockpit: spacers 5 mm at a time, stem length, stem angle. The bar's move is read back in
     millimetres, forward and up, labelled a preview and not a bike fit.
   - Saddle: height, how much post shows, cover colour.
   - Extras: one or two bottle cages, 500 or 750 ml bottles. In the side view a clash with the
     top tube or the other bottle is flagged; on the smallest frame a 750 ml bottle on the seat
     tube meets the top tube.
   - Colour: six frame finishes, six bar tapes.
   - Three sample frame sizes, a view switch, and a camera that goes to the part being changed.
4. **Checks.** Format, lint and types; unit checks; the wheel finder on generated photos; the app
   driven in Chrome at phone and desktop sizes, served with its live headers. GitHub runs them on
   every push (`.github/workflows/checks.yml`).

### Not built

- Using a rider's own photo in the app. The ruler exists in the core; the app has no photo flow
  yet. A working 2D try-on on the prototype's flat sample bike is in git history (the commit
  "Add an app shell with the prototype's 2D try-on on the sample bike").
- Real bikes and parts. Every frame shown is a made-up sample geometry.
- Licensed 3D models, photoreal "Develop" renders, accounts, saving and sharing.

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
- **The 3D bike is a generic original**, not a model of any real bike. It has no cables, no front
  derailleur and simplified hoods, pedals and derailleur. White paint reads flatter than chrome
  or graphite.
- **The 317 mm rim-edge radius is still an assumption** (311 mm bead seat plus about 6 mm).
- **The prototype's own test files were not available.** Only its five app files were. The
  checks here were rebuilt from the brief's description of them.

## Choices made so far

Each can be changed.

- npm workspaces: `packages/core`, `packages/sample-bike`, `apps/web`. TypeScript 6.0, because
  the linter does not yet support 7.
- Vitest for unit checks, Playwright for the app in Chrome.
- three.js for the showroom. It sends nothing anywhere.
- `@napi-rs/canvas`, for development only, to draw test photos without a browser.
- Fonts are self-hosted. The site's headers forbid the page from connecting to any other site.
- The page is marked `noindex` until launch, since the name is a working title.
- The showroom opens in chrome, the finish that shows the lighting best.

## Waiting on the founder

1. **The repository is public.** The brief names the founder and sets out the business plan, so
   no copy of it has been added. Say whether to add it as it is, add it with those parts left
   out, or make the repository private first.
2. **Where 3D models come from.** An exact model of a real bike needs a licensed file or the
   maker's permission. The showroom can be extended to load such files. Until then it shows the
   original generic bike.
3. **Whether the rider's own photo stays in the product.** A suggestion: the photo measures the
   rider's bike (wheelbase, rim depth, saddle and bar position) and sets up its 3D twin.
4. **Real bikes for the catalogue.** Geometry charts with sources, and the founder's own bikes'
   cockpit, freehub, axle and rotor standards.
5. **Twelve test photos**, if the photo flow stays: both bikes, drive side, different light and
   backgrounds, three deliberately off-square, location data removed.
6. **Netlify.** Nothing has been deployed. Say when to connect the repository.
7. **From the brief, still open:** the name, the monthly spend cap for Develop, where saved
   photos live and for how long, brand permissions.

## Next

Suggested order, for the founder to confirm or change.

1. Look at the showroom on a real phone and say what to change in the look and the bike.
2. Decide the three questions above: repository, 3D models, own photo.
3. Then one of:
   - **Real geometry.** A catalogue with sourced numbers, and a model and size picker.
   - **Own photo to 3D twin.** Bring the ruler into the app, fix shallow rims and dark walls
     first, and set the 3D bike up from the photo's measurements.
   - **A better bike.** Cables, front derailleur, finer hoods and drivetrain, a loader for
     licensed models, measure lines drawn on the bike.
