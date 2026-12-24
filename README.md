# Fitting Room

See new wheels on your own bike before buying them, at true scale. The name is a working title.

The app opens on a real bike, its own wheels on one side of a line and new ones on the other, and a row of
real wheels under it. Tap or swipe to one and it goes on the bike, on tyres that suit it, with its maker's
depth and weight, and what they mean beside the wheels the bike came on. "Before" puts those back. Pick
another bike, or put a photo of your own there with one button. From there you can check what to ask before
buying, and save or send the picture.

Each wheel is its maker's own picture: rim, lettering, spokes and hub, at its published depth,
behind the fork, the stays and the chain. The photo is measured by its own wheels, so it is all to
scale. It can be taken from the side or from an angle.

A road wheel goes on with road tyres and a gravel wheel with gravel tyres, drawn at their true height, and
the app sets their width beside the widest the frame's maker lists. Whether to run it is the rider's call.
Tyre width, walls and tread can be changed on their own too.

Everything happens on the rider's device, including the small open segmentation model that works
out what stands in front of the wheels. The photo is sent nowhere. Bikes, photos and the wheels tried
on them are kept in the browser for the next visit, until the rider clears them.

Makers' pictures are the makers' property and are not in this repository, so a copy built from it
alone has no bikes or wheels to compare. It opens on the bench instead, where it still measures a photo, and
redraws the rider's own rims deeper or shallower as a ruler is dragged. A named wheel or bike brings
its maker's published numbers, and the app says where each was read. It is not affiliated with any
maker.

Behind the first screen is a bench, with every wheel, tyre and depth to try (`#bench` in the
address), and behind that a 3D showroom, which draws bikes from their geometry charts in shapes of
the app's own.

## Run it

Node 22.

```sh
npm install
npm run dev        # the app, at http://localhost:5173 (also reachable from a phone on the same network)
npm run check      # format, lint, types and unit checks
npm run e2e        # builds the app and drives it in Chrome at phone and desktop sizes
npm run ruler      # reads and traces real photos kept outside the repository, and says how close each came
npm run shots      # saves real screenshots to shots/
npm run prototype  # the original browser prototype
```

`npm run e2e` needs Chrome for Playwright: `npx playwright install chromium` once.

## What is where

| Path                   | What it holds                                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web`             | The app: React and Vite. `src/room` is the first screen, a bike and a row of wheels; `src/TryOn.tsx` and `src/tryon` the bench; `src/Showroom.tsx` and `src/showroom` the 3D showroom, in three.js.                |
| `packages/core`        | Plain TypeScript, no page code. The ruler that reads a real photo, the wheel swap, the tyres, the rim change, the first ruler ported from the prototype, and the skeleton that turns a geometry chart into points. |
| `packages/catalogue`   | Real bikes, wheelsets and groupsets as numbers. Every number carries the page it was read on, the day, and whose number it is.                                                                                     |
| `tools/photos`         | Fetches makers' product photos, lifts the wheels off their backdrops, and lays out and traces the bikes the app starts with. The photos are the makers' property and are never committed.                          |
| `packages/sample-bike` | The prototype's flat sample bike, kept to generate test photos for the ruler.                                                                                                                                      |
| `prototype`            | The original browser prototype, unchanged. The core is checked against it.                                                                                                                                         |
| `docs/STATUS.md`       | Where the build stands, what is known not to work yet, and what is waiting on the founder.                                                                                                                         |
| `CLAUDE.md`            | Standing rules for Claude Code sessions in this repository.                                                                                                                                                        |

## Ground rules

- Geometry comes from measurement and arithmetic, never from a generative model.
- A maker's name appears only where the founder has cleared it, as text beside published numbers. No maker's logo, product photo or frame shape is in this repository, or drawn from memory.
- Every number of a real bike or part has a source and a read date, and a check fails without them.
- The app can show that published numbers conflict. It never says a part fits.
- A rider's photo stays on their device until they choose to send it. The site's headers enforce this.
