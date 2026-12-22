# The prototype

The browser prototype that came before this repository: add a bike photo, tap both wheels, check
the rings, drag the tape to set front and rear rim depth. It runs entirely in the browser.

These five files are kept exactly as they were handed over. Do not edit them: the TypeScript core
in `packages/core` is checked against `app/core.js` to the last bit (`packages/core/test/parity.test.ts`).

| File                              | What it holds                                                      |
| --------------------------------- | ------------------------------------------------------------------ |
| `app/core.js`                     | Measuring and morph, with no page code. Ported to `packages/core`. |
| `app/app.js`                      | Page logic: photo in, taps, rings, tape, save                      |
| `app/sample.js`                   | The sample bike drawing. Ported to `packages/sample-bike`.         |
| `app/index.html`, `app/style.css` | The page and its look                                              |

Open it with `npm run prototype` from the repository root.

The prototype's own test files were not handed over with these five. The checks in
`packages/core/test` were rebuilt from the build brief's description of them.
