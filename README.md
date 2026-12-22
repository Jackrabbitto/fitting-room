# Fitting Room

See new parts on a bike before buying them, at true scale. The name is a working title.

The app is a showroom: one bike in three dimensions on a dark floor, and a tray of parts under the
thumb. Rim depth, tyres, spacers, stem, saddle height, bottles and colours change as a ruler is
dragged, and every change is read back in millimetres. The bike is built from the numbers on a
geometry chart, so what is drawn is to scale by construction.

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
| `packages/sample-bike` | The prototype's flat sample bike, kept to generate test photos for the ruler.                                                                            |
| `prototype`            | The original browser prototype, unchanged. The core is checked against it.                                                                               |
| `docs/STATUS.md`       | Where the build stands, what is known not to work yet, and what is waiting on the founder.                                                               |
| `CLAUDE.md`            | Standing rules for Claude Code sessions in this repository.                                                                                              |

## Ground rules

- Geometry comes from measurement and arithmetic, never from a generative model.
- No maker's name, logo or likeness without written permission. The frames shown are made-up sample geometries.
- The app can show that published numbers conflict. It never says a part fits.
- A rider's photo stays on their device until they choose to send it. The site's headers enforce this.
