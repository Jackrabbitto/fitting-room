import * as ort from 'onnxruntime-web/wasm';
import {
  flatGround,
  prepareSwap,
  prepareTyre,
  readAngled,
  studyBike,
  type BikeMeasure,
  type BikeReading,
  type BikeStudy,
  type KnownSizes,
  type Segmenter,
  type SwapLayer,
  type TyreLayer,
} from '@fitting-room/core';
import { carriedModel } from './carried.ts';
import { greyOf, read, readFromTaps, rimWheel, type Grey } from './reading.ts';
import { openSegmenter } from './segmenter.ts';
import type { PhotoPixels } from './photo.ts';

/*
 * The slow work on a photo, off the page's own thread so that nothing on screen stalls: reading
 * the wheels, working out what stands in front of them, taking the old rims and spokes out, and
 * unrolling the tyres so that they can be drawn at another width.
 *
 * All of it happens on the rider's device. The only things fetched are the segmentation model's
 * files, from this site, the first time a photo needs them or is about to.
 */

interface Models {
  look: string;
  ask: string;
}

/** What the page asks for. Every question has a number, and its answer carries the same one. */
export type Ask =
  /** Only fetches the model, for a photo that is about to be chosen. */
  | { do: 'warm'; models: Models }
  | { do: 'open'; photo: PhotoPixels; finer?: PhotoPixels; read: boolean }
  | { do: 'closer'; near?: { x: number; y: number }[]; models: Models }
  | {
      do: 'study';
      first: BikeReading;
      known: KnownSizes;
      facesLeft?: boolean;
      models: Models;
    }
  | { do: 'ready'; study: BikeStudy; measure: BikeMeasure };

/** One wheel of the photo, ready for another to go in its place. */
export interface ReadyWheel {
  swap: SwapLayer;
  /** Its tyre, where the tyre's edge was read. */
  tyre: TyreLayer | null;
}

export type Answer =
  | { step: number }
  | { reading: BikeReading | null }
  | { study: BikeStudy }
  | { layers: { rear: ReadyWheel; front: ReadyWheel } }
  | { failed: string };

let photo: PhotoPixels | null = null;
let finer: PhotoPixels | undefined;
let made: Grey | null = null;
let model: Promise<Segmenter<ort.Tensor>> | null = null;

/** The photo's brightness: made when first wanted, which for a sample read beforehand may be never. */
const greyNow = (): Grey | null => (made ??= photo && greyOf(photo, finer));

/** About how big the two model files are together: a server that packs them does not say. */
const MODEL_BYTES = 18_970_000;

async function fetchAll(urls: string[], step: (share: number) => void): Promise<Uint8Array[]> {
  let got = 0;
  return Promise.all(
    urls.map(async (url) => {
      const answer = await fetch(url);
      if (!answer.ok || !answer.body) throw new Error(`${url} answered ${answer.status}`);
      const parts: Uint8Array[] = [];
      const reader = answer.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        step(Math.min(1, got / MODEL_BYTES));
      }
      const all = new Uint8Array(parts.reduce((t, p) => t + p.length, 0));
      let at = 0;
      for (const p of parts) {
        all.set(p, at);
        at += p.length;
      }
      return all;
    }),
  );
}

/** Who is told how much of the model has been fetched: whoever waits for it now, if anyone does. */
let hear: (share: number) => void = () => undefined;

function openModel(urls: Models, step?: (share: number) => void) {
  if (step) hear = step;
  model ??= (async () => {
    // one thread: more need the page to be cut off from every other site, which a preview is not
    ort.env.wasm.numThreads = 1;
    const [look, ask] = await fetchAll([urls.look, urls.ask], (share) => hear(share));
    return openSegmenter(ort, carriedModel(look), carriedModel(ask));
  })();
  model.catch(() => {
    model = null; // a dropped connection should not end the matter: the next photo tries again
  });
  return model;
}

async function answer(id: number, ask: Ask): Promise<void> {
  const say = (a: Answer, give: Transferable[] = []) => self.postMessage({ id, ...a }, { transfer: give });
  switch (ask.do) {
    case 'warm': {
      await openModel(ask.models);
      return;
    }
    case 'open': {
      photo = ask.photo;
      finer = ask.finer;
      made = null;
      if (!ask.read) return say({ reading: null });
      made = greyOf(photo, finer);
      return say({ reading: read(made) });
    }
    case 'closer': {
      // The quick reader knows a bike seen from the side. This one takes a photo from any angle, with
      // things in front of the wheels, and is slower: it asks the segmentation model.
      const grey = greyNow();
      if (!photo || !grey) return say({ failed: 'There is no photo to look at.' });
      const [a, b] = ask.near ?? [];
      const quick = a && b ? readFromTaps(grey, a, b) : null;
      if (quick) return say({ reading: quick });
      const seg = await openModel(ask.models, (share) => say({ step: 0.35 * share }));
      say({ step: 0.35 });
      const { px, W, H } = photo;
      const step = (share: number) => say({ step: 0.35 + 0.65 * share });
      return say({ reading: await readAngled(px, W, H, seg, { near: ask.near, step }) });
    }
    case 'study': {
      const grey = greyNow();
      if (!photo || !grey) return say({ failed: 'There is no photo to look at.' });
      const seg = await openModel(ask.models, (share) => say({ step: 0.35 * share }));
      say({ step: 0.35 });
      const study = await studyBike(
        photo.px,
        photo.W,
        photo.H,
        { g: grey.g, W: grey.W, H: grey.H, k: grey.k },
        ask.first,
        seg,
        ask.known,
        ask.facesLeft,
        (share) => say({ step: 0.35 + 0.65 * share }),
      );
      return say({ study });
    }
    case 'ready': {
      if (!photo) return say({ failed: 'There is no photo to look at.' });
      const { px, W, H } = photo;
      const { bike, front, facesLeft } = ask.study;
      const [rear, fore] = facesLeft ? (['right', 'left'] as const) : (['left', 'right'] as const);
      const ground = flatGround(px, W, H);
      const make = (side: 'left' | 'right', mask: BikeStudy['front']['rear']): ReadyWheel => {
        const { edge, pxPerMm } = ask.measure[side];
        const { shape, tyre } = bike[side];
        const swap = prepareSwap(px, W, H, rimWheel(bike[side], ask.measure[side]), pxPerMm, mask, ground);
        return {
          swap,
          tyre: tyre && prepareTyre(px, W, H, { shape, edge, tyre }, pxPerMm, mask, swap.white, ground),
        };
      };
      const layers = { rear: make(rear, front.rear), front: make(fore, front.front) };
      // handed over, not copied: every list of numbers in them
      const give = [layers.rear, layers.front]
        .flatMap(({ swap, tyre }) => [...Object.values(swap), ...Object.values(tyre ?? {})])
        .flatMap((part) => (ArrayBuffer.isView(part) ? [part.buffer as ArrayBuffer] : []));
      return say({ layers }, [...new Set(give)]);
    }
  }
}

self.onmessage = (e: MessageEvent<Ask & { id: number }>) => {
  const { id, ...ask } = e.data;
  answer(id, ask as Ask).catch((error: unknown) => {
    self.postMessage({ id, failed: error instanceof Error ? error.message : String(error) });
  });
};
