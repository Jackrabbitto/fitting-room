/*
 * Draws the app's icons: a wheel in the showroom's dark, its rim a chrome ruler with one green mark.
 * Run with `node scripts/make-icons.mjs` after changing the drawing; the PNGs are committed.
 */
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';

const OUT = new URL('../apps/web/public/', import.meta.url);
const SKY = '#060907';
const GLOW = '#1d2620';
const GREEN = '#46e463';
const INK = '#0c0f0d';

/** `inset` is how much of the square to leave empty round the wheel: more for a maskable icon. */
function draw(size, inset) {
  const canvas = createCanvas(size, size);
  const c = canvas.getContext('2d');
  // the showroom's dark, with its pool of light
  const pool = c.createRadialGradient(size / 2, size * 0.42, 0, size / 2, size * 0.42, size * 0.75);
  pool.addColorStop(0, GLOW);
  pool.addColorStop(1, SKY);
  c.fillStyle = pool;
  c.fillRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = (size / 2) * (1 - inset);
  // tyre
  c.beginPath();
  c.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
  c.lineWidth = r * 0.1;
  c.strokeStyle = '#1b1d1f';
  c.stroke();
  // rim: a band of chrome, lit from above
  const outer = r * 0.9;
  const inner = r * 0.6;
  const chrome = c.createLinearGradient(0, cy - outer, 0, cy + outer);
  chrome.addColorStop(0, '#ffffff');
  chrome.addColorStop(0.38, '#c3c8d2');
  chrome.addColorStop(0.5, '#5c6068');
  chrome.addColorStop(0.72, '#e2e5ea');
  chrome.addColorStop(1, '#8d929b');
  c.beginPath();
  c.arc(cx, cy, (outer + inner) / 2, 0, Math.PI * 2);
  c.lineWidth = outer - inner;
  c.strokeStyle = chrome;
  c.stroke();
  // ruler ticks round it, long every fifth, and one in the Studio's green
  c.lineCap = 'butt';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const len = (outer - inner) * (i % 5 === 0 ? 0.62 : 0.3);
    c.strokeStyle = i === 0 ? GREEN : INK;
    c.lineWidth = r * (i === 0 ? 0.05 : i % 5 === 0 ? 0.022 : 0.014);
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    c.lineTo(
      cx + Math.cos(a) * (outer - (i === 0 ? outer - inner : len)),
      cy + Math.sin(a) * (outer - (i === 0 ? outer - inner : len)),
    );
    c.stroke();
  }
  // hub
  c.beginPath();
  c.arc(cx, cy, r * 0.09, 0, Math.PI * 2);
  c.fillStyle = '#f1ede4';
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
