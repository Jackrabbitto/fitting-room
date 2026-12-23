import type { Facts } from './words.ts';

/*
 * What was settled, as one picture to keep or send: the bike on both pairs of wheels, one above the
 * other, with their makers' numbers. It is put together here from what is on the screen, and goes
 * nowhere until the rider sends it themselves.
 */

const W = 1080;
const EDGE = 48;
const FACE = '"Departure Mono", ui-monospace, monospace';
const INK = '#f1ede4';
const MUTED = '#a8a399';
const ACCENT = '#46e463';

export interface Shown {
  /** The bike with these wheels on, as it is on the screen. */
  view: HTMLCanvasElement;
  facts: Facts;
  kept: boolean;
}

/** Draws the picture, or gives nothing where this device has no drawing surface to spare. */
export async function pictureOf(
  question: string,
  answer: string,
  sides: readonly Shown[],
): Promise<Blob | null> {
  const views = sides.map(({ view }) => {
    const k = W / view.width;
    return { w: W, h: Math.round(view.height * k) };
  });
  const head = 190;
  const foot = 118;
  const mark = 62;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = head + views.reduce((sum, { h }) => sum + h + foot, 0) + mark;
  const c = canvas.getContext('2d');
  if (!c || !views.every(({ h }) => h > 0)) return null;
  c.fillStyle = '#0b0f0c';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.textBaseline = 'alphabetic';
  /** Writes a line no wider than the picture: smaller by whole steps of the type's own grid if it has to be. */
  const write = (text: string, x: number, y: number, size: number, colour: string, room = W - 2 * EDGE) => {
    let px = size;
    c.font = `${px}px ${FACE}`;
    while (px > 22 && c.measureText(text).width > room) {
      px -= 5.5;
      c.font = `${px}px ${FACE}`;
    }
    c.fillStyle = colour;
    c.fillText(text, x, y, room);
  };
  write(question.toUpperCase(), EDGE, 78, 27.5, MUTED);
  write(answer, EDGE, 140, 55, INK);
  let y = head;
  sides.forEach(({ view, facts, kept }, i) => {
    const { w, h } = views[i];
    c.drawImage(view, 0, y, w, h);
    y += h;
    const numbers = [facts.depth && `${facts.depth} mm`, facts.weight && `${facts.weight} g`]
      .filter(Boolean)
      .join(' · ');
    write(`${facts.maker}${kept ? ' · Kept' : ''}`.toUpperCase(), EDGE, y + 44, 27.5, kept ? ACCENT : MUTED);
    c.textAlign = 'right';
    write(numbers, W - EDGE, y + 88, 38.5, INK, 460);
    c.textAlign = 'left';
    write(facts.name, EDGE, y + 88, 38.5, INK, W - 2 * EDGE - 480);
    y += foot;
  });
  write('FITTING ROOM', EDGE, y + 24, 22, MUTED);
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
}
