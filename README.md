# Fitting Room

See new parts on a bike before buying them, at true scale. The name is a working title.

The app is a showroom: one bike in three dimensions on a dark floor, and a tray of parts under the
thumb. Frame and size, wheels, gears, cockpit, saddle height, bottles and colours change at a
touch, and every change is read back in millimetres. The bike is built from the numbers on a
geometry chart, so what is drawn is to scale by construction.

A real bike is drawn as a generic frame on its maker's published geometry, and a named wheelset or
groupset brings its maker's published numbers. The app says where each number was read and when.
The shapes and lettering are the app's own, and it is not affiliated with any maker.

Under it sits the photo ruler from the prototype: two taps on a side-on photo, and the wheels are
measured from their own known size.

## Run it

Node 22.

```sh
npm install
npm run dev        # the app, at http://localhost:5173 (also reachable from a phone on the same network)
npm run check      # format, lint, types and unit checks
npm run e2e        # builds the app and drives it in Chrome at phone and desktop sizes
npm run shots      # saves real screenshots to shots/
npm run prototype  # the original browser prototype
```

`npm run e2e` needs Chrome for Playwright: `npx playwright install chromium` once.

## What is where

| Path                   | What it holds                                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`             | The app: React, Vite and three.js. `src/showroom` builds and lights the bike; `src/ui` and `src/App.tsx` are the controls.                               |
| `packages/core`        | Plain TypeScript, no page code. The photo ruler and rim-depth morph ported from the prototype, and the skeleton that turns a geometry chart into points. |
| `packages/catalogue`   | Real bikes, wheelsets and groupsets as numbers. Every number carries the page it was read on, the day, and whose number it is.                           |
| `tools/photos`         | Fetches makers' product photos and cuts them into layers for the photo view. The photos are the makers' property and are never committed.                |
| `packages/sample-bike` | The prototype's flat sample bike, kept to generate test photos for the ruler.                                                                            |
| `prototype`            | The original browser prototype, unchanged. The core is checked against it.                                                                               |
| `docs/STATUS.md`       | Where the build stands, what is known not to work yet, and what is waiting on the founder.                                                               |
| `CLAUDE.md`            | Standing rules for Claude Code sessions in this repository.                                                                                              |

## Ground rules

- Geometry comes from measurement and arithmetic, never from a generative model.
- A maker's name appears only where the founder has cleared it, as text beside published numbers. No maker's logo, product photo or frame shape is used.
- Every number of a real bike or part has a source and a read date, and a check fails without them.
- The app can show that published numbers conflict. It never says a part fits.
- A rider's photo stays on their device until they choose to send it. The site's headers enforce this.
