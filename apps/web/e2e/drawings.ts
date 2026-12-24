import { createCanvas } from '@napi-rs/canvas';
import { drawSampleBike, type SampleContext } from '@fitting-room/sample-bike';
import { turned } from '@fitting-room/sample-bike/turned';

/* Drawings of the sample bike, as files: handed to the page the way a rider hands over a photo. */

/** How far a 45 mm tyre stands over the edge of its rim. The sample bike's own, 28 mm ones, stand 22. */
const STANDS_MM = 40.8;

/**
 * A drawing of a bike as a file: as it is, squeezed at a slant the way a real photo is, on the white ground of
 * a maker's picture, there on gravel tyres as well, or with no bike in it.
 */
export function drawing(kind: 'square' | 'slanted' | 'studio' | 'gravel' | 'empty'): Buffer {
  const W = 1500;
  const H = 1000;
  const canvas = createCanvas(W, H);
  const c = canvas.getContext('2d');
  if (kind === 'studio' || kind === 'gravel') {
    const { rear, front, truth } = drawSampleBike(c as unknown as SampleContext, W, H, {
      backdrop: false,
      rimDepthMm: { rear: 55, front: 55 },
    });
    c.globalCompositeOperation = 'destination-over';
    if (kind === 'gravel')
      for (const { cx, cy, ro } of [rear, front]) {
        c.beginPath();
        c.arc(cx, cy, ro + STANDS_MM * truth.pxPerMm, 0, Math.PI * 2);
        c.arc(cx, cy, ro, 0, Math.PI * 2, true);
        c.fillStyle = '#161719';
        c.fill();
      }
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, W, H);
    return canvas.toBuffer('image/png');
  }
  c.fillStyle = '#c9cdc6';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#9da29a';
  c.fillRect(0, H * 0.86, W, H * 0.14);
  if (kind === 'square') drawSampleBike(c as unknown as SampleContext, W, H);
  if (kind === 'slanted') {
    // 20 degrees off square: 0.94 as long along a direction 25 degrees from across
    const phi = (25 * Math.PI) / 180;
    const k = 0.94 - 1;
    const a = 1 + k * Math.cos(phi) ** 2;
    const b = k * Math.cos(phi) * Math.sin(phi);
    const d = 1 + k * Math.sin(phi) ** 2;
    c.translate(W / 2, H / 2);
    c.transform(a, b, b, d, 0, 0);
    c.translate(-W / 2, -H / 2);
    drawSampleBike(c as unknown as SampleContext, W, H, {
      backdrop: false,
      rimDepthMm: { rear: 60, front: 40 },
    });
  }
  return canvas.toBuffer('image/png');
}

/** The same bike from well round to one side, as if leaning on something: the front wheel nearer the camera. */
export function fromAnAngle(yawDeg: number): Buffer {
  const flat = createCanvas(1905, 1190);
  drawSampleBike(flat.getContext('2d') as unknown as SampleContext, flat.width, flat.height);
  const { data } = flat.getContext('2d').getImageData(0, 0, flat.width, flat.height);
  const seen = turned(
    { px: data, W: flat.width, H: flat.height },
    { yawDeg, distance: 1.5, W: 1500, H: 1000, zoom: 0.85 },
  );
  const canvas = createCanvas(seen.W, seen.H);
  const c = canvas.getContext('2d');
  const image = c.createImageData(seen.W, seen.H);
  image.data.set(seen.px);
  c.putImageData(image, 0, 0);
  return canvas.toBuffer('image/png');
}
