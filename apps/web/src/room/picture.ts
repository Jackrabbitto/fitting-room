import type { Wheelset } from '@fitting-room/catalogue';
import type { WorkingPhoto } from '../tryon/photo.ts';
import { arrange, type BikeIn } from './arrange.ts';
import { paint } from './paint.ts';
import { called, numbersOf } from './words.ts';
import { AS_PHOTOGRAPHED, type Fitting } from './workshop.ts';

/*
 * The bike on the wheels that were tried, as one picture to keep or send: as it stands on the screen, with
 * the numbers, and small beside it the way it was. It is put together here, on the device, and goes
 * nowhere until the rider sends it themselves.
 */

/** The picture is laid out as a narrow screen, and drawn three times as fine. */
const W = 360;
const FINE = 3;
const EDGE = 22;
/** How much room the bike is given: the layout would put a row of wheels under it, which this leaves out. */
const ROOM = { W, H: 520, head: 24, foot: 0 };
const SMALL = 0.36;

const INK = '#0b0c0e';
const MUTED = '#4b5258';
const FACE = "'Mona Sans Variable', system-ui, sans-serif";

export interface Kept {
  photo: WorkingPhoto;
  place: BikeIn;
  fitting: Fitting;
  set: Wheelset;
  /** What it means for this bike, in a line. */
  note?: string;
  /** The wheels it was photographed with, where somebody has said which they are. */
  own?: Wheelset;
}

/** Draws the picture, or gives nothing where this device has no drawing surface to spare. */
export async function pictureOf({ photo, place, fitting, set, note, own }: Kept): Promise<Blob | null> {
  const at = arrange(ROOM, place);
  const name = at.edge + 40;
  const small = { x: EDGE, y: name + (note ? 98 : 72), h: SMALL * (at.edge + 10 - at.from) };
  const H = Math.round(small.y + small.h + 30);

  const source = document.createElement('canvas');
  source.width = photo.W;
  source.height = photo.H;
  source.getContext('2d')?.putImageData(photo.pixels, 0, 0);
  const canvas = document.createElement('canvas');
  canvas.width = W * FINE;
  canvas.height = H * FINE;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.scale(FINE, FINE);

  const floor = c.createLinearGradient(0, at.edge, 0, H);
  floor.addColorStop(0, '#ffffff');
  floor.addColorStop(1, '#eceeef');
  c.fillStyle = floor;
  c.fillRect(0, 0, W, H);

  /** The bike as it is on the screen, with the shade its photo throws on the floor. */
  const bike = (on: Fitting) => {
    const shade = c.createLinearGradient(0, at.edge, 0, at.edge + 14);
    shade.addColorStop(0, 'rgb(20 24 28 / 0.18)');
    shade.addColorStop(0.5, 'rgb(20 24 28 / 0.05)');
    shade.addColorStop(1, 'rgb(20 24 28 / 0)');
    c.fillStyle = shade;
    c.fillRect(at.left, at.edge, at.right - at.left, 14);
    paint(c, { photo: source, at, on });
  };
  bike(fitting);

  /** Writes a line no wider than there is room for: smaller if it has to be. */
  const write = (text: string, x: number, y: number, look: string, px: number, room: number, ink = INK) => {
    let size = px;
    do c.font = `${look} ${size}px ${FACE}`;
    while (c.measureText(text).width > room && (size -= 0.5) > 9);
    c.fillStyle = ink;
    c.fillText(text, x, y, room);
  };
  const wide = W - 2 * EDGE;
  write(called(set), EDGE, name, '600 semi-expanded', 23, wide);
  const { depth, weight, tyres } = numbersOf(set);
  const third = wide / 3;
  [
    [depth, 'rim depth'],
    [weight, 'the pair'],
    [tyres, 'tyres'],
  ].forEach(([value, what], i) => {
    if (!value) return;
    write(value, EDGE + i * third, name + 28, '600', 16, third - 8);
    write(what!, EDGE + i * third, name + 44, '400', 12, third - 8, MUTED);
  });
  if (note) write(note, EDGE, name + 72, '400', 14, wide);

  c.save();
  c.beginPath();
  c.rect(small.x, small.y, SMALL * W, small.h);
  c.clip();
  c.translate(small.x, small.y);
  c.scale(SMALL, SMALL);
  c.translate(0, -at.from);
  bike(AS_PHOTOGRAPHED);
  c.restore();
  const beside = small.x + SMALL * W + 14;
  const room = W - EDGE - beside;
  write('Before', beside, small.y + 15, '600', 14, room);
  if (own) {
    const was = numbersOf(own);
    write(called(own), beside, small.y + 34, '400', 13, room, MUTED);
    write([was.depth, was.weight].filter(Boolean).join(', '), beside, small.y + 51, '400', 13, room, MUTED);
  }
  write('fitting room', beside, small.y + small.h - 3, '600 semi-expanded', 13, room);
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
}
