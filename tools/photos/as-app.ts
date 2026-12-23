import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import * as ort from 'onnxruntime-web/wasm';
import {
  quarter,
  readAngled,
  readBike,
  studyBike,
  toGray,
  type BikeReading,
  type GreyPhoto,
  type BikeStudy,
  type KnownSizes,
  type Segmenter,
} from '../../packages/core/src/index.ts';
import { carriedModel } from '../../apps/web/src/tryon/carried.ts';
import { openSegmenter } from '../../apps/web/src/tryon/segmenter.ts';

/*
 * A photo read exactly as the app reads a rider's own, but from a script: the same sizes, the same
 * steps, the same model files.
 */

export const ROOT = path.join(import.meta.dirname, '..', '..');
const MODELS = path.join(ROOT, 'apps', 'web', 'public', 'models');

/** The sizes the app works on a photo at, and reads it at: see apps/web/src/tryon/photo.ts. */
const LONGEST = 1800;
const LONGEST_READ = 2800;

export async function openTracer(): Promise<Segmenter<ort.Tensor>> {
  const require = createRequire(import.meta.url);
  ort.env.wasm.wasmPaths = path.dirname(require.resolve('onnxruntime-web/wasm')) + path.sep;
  ort.env.wasm.numThreads = 4;
  return openSegmenter(
    ort,
    carriedModel(readFileSync(path.join(MODELS, 'mobile-sam-look.wasm'))),
    carriedModel(readFileSync(path.join(MODELS, 'mobile-sam-ask.wasm'))),
  );
}

export interface AsApp {
  /** The photo at the size the app works on it, on a canvas. Readings are in its pixels. */
  canvas: Canvas;
  W: number;
  H: number;
  /** The grey copy the wheels' edges are read on. */
  grey: GreyPhoto;
  /** The first reading, with no help, or none. */
  first: BikeReading | null;
  /** Whether it took the reader for photos taken from an angle. */
  angled: boolean;
  /** The closer look that follows it. */
  trace: (known?: KnownSizes) => Promise<BikeStudy>;
}

export async function readAsApp(file: string, tracer: Segmenter<ort.Tensor>): Promise<AsApp> {
  const img = await loadImage(file);
  const at = (longest: number) => {
    const k = Math.min(1, longest / Math.max(img.width, img.height));
    const W = Math.round(img.width * k);
    const H = Math.round(img.height * k);
    const canvas = createCanvas(W, H);
    const c = canvas.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, W, H);
    return { W, H, canvas, px: c.getImageData(0, 0, W, H).data };
  };
  const photo = at(LONGEST);
  const finer = Math.max(img.width, img.height) > LONGEST * 1.1 ? at(LONGEST_READ) : photo;
  const g = toGray(finer.px, finer.W, finer.H);
  const k = photo.W / finer.W;
  const found = readBike(g, finer.W, finer.H, quarter(g, finer.W, finer.H), 4);
  const ring = <T extends { cx: number; cy: number; r: number }>(r: T): T => ({
    ...r,
    cx: r.cx * k,
    cy: r.cy * k,
    r: r.r * k,
  });
  const wheel = (w: BikeReading['left']): BikeReading['left'] => ({
    shape: w.shape,
    inner: ring(w.inner),
    tyre: w.tyre && ring(w.tyre),
    between: w.between.map(ring),
  });
  const grey = { g, W: finer.W, H: finer.H, k };
  const first = found
    ? { left: wheel(found.left), right: wheel(found.right) }
    : await readAngled(photo.px, photo.W, photo.H, tracer);
  return {
    canvas: photo.canvas,
    W: photo.W,
    H: photo.H,
    grey,
    first,
    angled: !found,
    trace: (known) => {
      if (!first) throw new Error('No wheels were read in this photo.');
      return studyBike(photo.px, photo.W, photo.H, grey, first, tracer, known);
    },
  };
}
