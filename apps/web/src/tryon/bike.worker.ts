import * as ort from 'onnxruntime-web/wasm';
import {
  prepareSwap,
  studyBike,
  type BikeMeasure,
  type BikeReading,
  type BikeStudy,
  type KnownSizes,
  type Segmenter,
  type SwapLayer,
} from '@fitting-room/core';
import { carriedModel } from './carried.ts';
import { greyOf, read, readFromTaps, rimWheel, type Grey } from './reading.ts';
import { openSegmenter } from './segmenter.ts';
import type { PhotoPixels } from './photo.ts';

/*
 * The slow work on a photo, off the page's own thread so that nothing on screen stalls: reading
 * the wheels, working out what stands in front of them, and taking the old rims and spokes out.
 *
 * All of it happens on the rider's device. The only things fetched are the segmentation model's
 * files, from this site, the first time a photo needs them.
 */

/** What the page asks for. Every question has a number, and its answer carries the same one. */
export type Ask =
  | { do: 'open'; photo: PhotoPixels; finer?: PhotoPixels; read: boolean }
  | { do: 'taps'; a: { x: number; y: number }; b: { x: number; y: number } }
  | {
      do: 'study';
      first: BikeReading;
      known: KnownSizes;
      facesLeft?: boolean;
      models: { look: string; ask: string };
    }
  | { do: 'ready'; study: BikeStudy; measure: BikeMeasure };

export type Answer =
  | { step: number }
  | { reading: BikeReading | null }
  | { study: BikeStudy }
  | { layers: { rear: SwapLayer; front: SwapLayer } }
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

function openModel(urls: { look: string; ask: string }, step: (share: number) => void) {
  model ??= (async () => {
    // one thread: more need the page to be cut off from every other site, which a preview is not
    ort.env.wasm.numThreads = 1;
    const [look, ask] = await fetchAll([urls.look, urls.ask], step);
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
    case 'open': {
      photo = ask.photo;
      finer = ask.finer;
      made = null;
      if (!ask.read) return say({ reading: null });
      made = greyOf(photo, finer);
      return say({ reading: read(made) });
    }
    case 'taps': {
      const grey = greyNow();
      return say({ reading: grey && readFromTaps(grey, ask.a, ask.b) });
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
      const make = (side: 'left' | 'right', mask: BikeStudy['front']['rear']) =>
        prepareSwap(px, W, H, rimWheel(bike[side], ask.measure[side]), ask.measure[side].pxPerMm, mask);
      const layers = { rear: make(rear, front.rear), front: make(fore, front.front) };
      const give = [layers.rear, layers.front].flatMap((l) => [
        l.orig.buffer,
        l.bare.buffer,
        l.front.buffer,
        l.rho.buffer,
        l.turn.buffer,
      ]) as ArrayBuffer[];
      return say({ layers }, give);
    }
  }
}

self.onmessage = (e: MessageEvent<Ask & { id: number }>) => {
  const { id, ...ask } = e.data;
  answer(id, ask as Ask).catch((error: unknown) => {
    self.postMessage({ id, failed: error instanceof Error ? error.message : String(error) });
  });
};
