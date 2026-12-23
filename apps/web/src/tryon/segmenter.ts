import { SEGMENT_INPUT, SEGMENT_MASK, type SegmentAnswer, type Segmenter } from '@fitting-room/core';
import type * as Ort from 'onnxruntime-web/wasm';

/*
 * The segmentation model, run on the rider's own device.
 *
 * The runtime and the model's two files are handed in, so the page's worker and the scripts that
 * prepare the samples use the same code. See public/models/NOTICE.txt for what the model is.
 */

type Seen = Ort.Tensor;

/** What the model was trained to expect of a picture's colours. */
const MEAN = [123.675, 116.28, 103.53];
const SPREAD = [58.395, 57.12, 57.375];

export async function openSegmenter(
  ort: typeof Ort,
  look: ArrayBuffer | Uint8Array,
  ask: ArrayBuffer | Uint8Array,
): Promise<Segmenter<Seen>> {
  const options: Ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'] };
  const bytes = (b: ArrayBuffer | Uint8Array) => (b instanceof Uint8Array ? b : new Uint8Array(b));
  const looker = await ort.InferenceSession.create(bytes(look), options);
  const asker = await ort.InferenceSession.create(bytes(ask), options);
  const n = SEGMENT_INPUT * SEGMENT_INPUT;
  const noMask = new ort.Tensor('float32', new Float32Array(SEGMENT_MASK * SEGMENT_MASK), [
    1,
    1,
    SEGMENT_MASK,
    SEGMENT_MASK,
  ]);
  const hasNoMask = new ort.Tensor('float32', new Float32Array(1), [1]);
  const size = new ort.Tensor('float32', new Float32Array([SEGMENT_MASK, SEGMENT_MASK]), [2]);

  return {
    async look(rgb) {
      const x = new Float32Array(rgb.length);
      for (let c = 0; c < 3; c++) {
        const mean = MEAN[c];
        const spread = SPREAD[c];
        for (let i = c * n; i < (c + 1) * n; i++) x[i] = (rgb[i] - mean) / spread;
      }
      const seen = await looker.run({
        x: new ort.Tensor('float32', x, [1, 3, SEGMENT_INPUT, SEGMENT_INPUT]),
      });
      return seen.image_embeddings as Seen;
    },
    async ask(seen, points, labels): Promise<SegmentAnswer> {
      // the model wants one more point, marked as no point at all, when it is given no box
      const at = new Float32Array((points.length + 1) * 2);
      const kind = new Float32Array(points.length + 1);
      points.forEach((p, i) => {
        at[i * 2] = p[0];
        at[i * 2 + 1] = p[1];
        kind[i] = labels[i];
      });
      kind[points.length] = -1;
      const answer = await asker.run(
        {
          image_embeddings: seen,
          point_coords: new ort.Tensor('float32', at, [1, points.length + 1, 2]),
          point_labels: new ort.Tensor('float32', kind, [1, points.length + 1]),
          mask_input: noMask,
          has_mask_input: hasNoMask,
          orig_im_size: size,
        },
        ['low_res_masks', 'iou_predictions'],
      );
      return {
        masks: answer.low_res_masks.data as Float32Array,
        iou: answer.iou_predictions.data as Float32Array,
      };
    },
  };
}
