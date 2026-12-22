/*
 * Draws the app's icons: a wheel on the cutting mat, its rim a length of yellow tape measure.
 * Run with `node scripts/make-icons.mjs` after changing the drawing; the PNGs are committed.
 */
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';

const OUT = new URL('../apps/web/public/', import.meta.url);
const MAT = '#1c4840';
const MAT_LINE = 'rgba(255,224,130,0.10)';
const TAPE = '#ffd23f';
const ON_TAPE = '#16302b';
const CHALK = '#f2efe4';

/** `inset` is how much of the square to leave empty round the wheel: more for a maskable icon. */
function draw(size, inset) {
  const canvas = createCanvas(size, size);
  const c = canvas.getContext('2d');
  c.fillStyle = MAT;
  c.fillRect(0, 0, size, size);
  // the mat's grid
  c.strokeStyle = MAT_LINE;
  c.lineWidth = Math.max(1, size / 256);
  const cell = size / 8;
  for (let i = 1; i < 8; i++) {
    c.beginPath();
    c.moveTo(i * cell, 0);
    c.lineTo(i * cell, size);
    c.moveTo(0, i * cell);
    c.lineTo(size, i * cell);
    c.stroke();
  }
  const cx = size / 2;
  const cy = size / 2;
  const r = (size / 2) * (1 - inset);
  // tyre
  c.beginPath();
  c.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
  c.lineWidth = r * 0.1;
  c.strokeStyle = ON_TAPE;
  c.stroke();
  // rim: a band of tape measure
  const outer = r * 0.9;
  const inner = r * 0.6;
  c.beginPath();
  c.arc(cx, cy, (outer + inner) / 2, 0, Math.PI * 2);
  c.lineWidth = outer - inner;
  c.strokeStyle = TAPE;
  c.stroke();
  // ticks, long every fifth
  c.strokeStyle = ON_TAPE;
  c.lineCap = 'butt';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const len = (outer - inner) * (i % 5 === 0 ? 0.62 : 0.3);
    c.lineWidth = r * (i % 5 === 0 ? 0.022 : 0.014);
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    c.lineTo(cx + Math.cos(a) * (outer - len), cy + Math.sin(a) * (outer - len));
    c.stroke();
  }
  // hub
  c.beginPath();
  c.arc(cx, cy, r * 0.09, 0, Math.PI * 2);
  c.fillStyle = CHALK;
  c.fill();
  return canvas.toBuffer('image/png');
}

for (const [name, size, inset] of [
  ['icon-192.png', 192, 0.1],
  ['icon-512.png', 512, 0.1],
  ['icon-maskable-512.png', 512, 0.3],
  ['apple-touch-icon.png', 180, 0.14],
]) {
  writeFileSync(new URL(name, OUT), draw(size, inset));
  console.log('wrote', name);
}
