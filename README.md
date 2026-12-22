# Fitting Room

See new parts on a bike before buying them, at true scale. The name is a working title.

The app opens on a photo of a bike. The photo is measured by its own wheels, on the device, and
the rims are redrawn deeper or shallower as a ruler is dragged: your own bike, with other rims, at
the size they would really be. The wheelbase, the rim depths and how far off square the camera
stood are read back, so the measuring can be checked against numbers you know. The photo is sent
nowhere.

A named wheelset or bike brings its maker's published numbers, and the app says where each was
read and when. It is not affiliated with any maker.

Behind the Photo tab there is also a 3D showroom, which draws bikes from their geometry charts in
shapes of the app's own.

## Run it

Node 22.

```sh
npm install
npm run dev        # the app, at http://localhost:5173 (also reachable from a phone on the same network)
npm run check      # format, lint, types and unit checks
npm run e2e        # builds the app and drives it in Chrome at phone and desktop sizes
npm run ruler      # reads real photos kept outside the repository, and says how close each came
npm run shots      # saves real screenshots to shots/
npm run prototype  # the original browser prototype
```

`npm run e2e` needs Chrome for Playwright: `npx playwright install chromium` once.

## What is where

| Path                   | What it holds                                                                                                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`             | The app: React and Vite. `src/TryOn.tsx` and `src/tryon` are the photo screen; `src/Showroom.tsx` and `src/showroom` the 3D showroom, in three.js.                                      |
| `packages/core`        | Plain TypeScript, no page code. The ruler that reads a real photo, the rim change, the first ruler ported from the prototype, and the skeleton that turns a geometry chart into points. |
| `packages/catalogue`   | Real bikes, wheelsets and groupsets as numbers. Every number carries the page it was read on, the day, and whose number it is.                                                          |
| `tools/photos`         | Fetches makers' product photos and cuts them into layers for the photo view. The photos are the makers' property and are never committed.                                               |
| `packages/sample-bike` | The prototype's flat sample bike, kept to generate test photos for the ruler.                                                                                                           |
| `prototype`            | The original browser prototype, unchanged. The core is checked against it.                                                                                                              |
| `docs/STATUS.md`       | Where the build stands, what is known not to work yet, and what is waiting on the founder.                                                                                              |
| `CLAUDE.md`            | Standing rules for Claude Code sessions in this repository.                                                                                                                             |

## Ground rules

- Geometry comes from measurement and arithmetic, never from a generative model.
- A maker's name appears only where the founder has cleared it, as text beside published numbers. No maker's logo, product photo or frame shape is used.
- Every number of a real bike or part has a source and a read date, and a check fails without them.
- The app can show that published numbers conflict. It never says a part fits.
- A rider's photo stays on their device until they choose to send it. The site's headers enforce this.
