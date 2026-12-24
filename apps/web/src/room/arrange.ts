import { mostFor } from './row.ts';

/*
 * Where everything on the screen goes: how large the bike is, where its photo ends, and how large the
 * wheels in the row under it are. The bike is as large as the screen allows, and its photo ends a little
 * under its wheels.
 *
 * All of it is worked out from what was measured in the photo. Nothing here knows about the page.
 */

/** A tyre's outline: its middle, and how far it reaches from there, across and down. */
export interface Round {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/** The bike in its photo, in the photo's own pixels. */
export interface BikeIn {
  W: number;
  H: number;
  /** The left wheel and the right one. */
  wheels: readonly [Round, Round];
  /** How far a rim's outer edge is from its middle, about. */
  rim: number;
  /** The highest the bike reaches. */
  top: number;
}

/** The screen, and how much of it is spoken for. */
export interface Room {
  W: number;
  H: number;
  /** What is over the photo ends here: the bike stays below it. */
  head: number;
  /** How much the words and the button under the row take up. */
  foot: number;
  /**
   * Where a photo begins that has too little wall above the bike for what is over it: under that, unless
   * this says otherwise. Any other photo begins at the top of the screen.
   */
  short?: number;
  /** Whether that is no more than the bar, which a photo may go on behind where it would be small without. */
  bar?: boolean;
  /** Whether the row stands elsewhere, and the photo has all the height. */
  alone?: boolean;
  /** Whether nothing is behind the bike, so that its picture may begin anywhere and nobody sees where. */
  cutOut?: boolean;
}

export interface Arranged {
  /** Screen pixels to a photo pixel, and where the photo's own corner goes. */
  k: number;
  x: number;
  y: number;
  /** The photo is seen from here to here, down the screen and across it. */
  from: number;
  edge: number;
  left: number;
  right: number;
  /** How large a wheel in the row is, and where its top is. */
  wheel: number;
  stand: number;
}

/** How much ground a photo shows under the lower of its wheels, in tyre radii. */
const GROUND = 0.09;
/** The least beside them on a phone, and how much more of it there is with every pixel a screen is wider. */
const BESIDE = 12;
const PHONE = 390;
const MORE_BESIDE = 0.08;
/** The two buttons on the photo's edge reach this far below it. */
const BUTTONS = 18;
/** Between those and the wheels in the row, and between the wheels and the words under them. */
const OVER_ROW = 12;
const UNDER_ROW = 14;
/** The least and the most a wheel in the row is across, and how much under the least may be asked of it. */
export const ROW_LEAST = 84;
const ROW_GIVES = 14;
const ROW_MOST = 184;
/** How much smaller than the screen allows the bike may get, before the row gets as small as it can. */
const BIKE_GIVES = 0.13;
/** How much of what a photo shows above the bike may be left out. */
const WALL_GIVES = 0.95;
/** The bike may reach this far up into the space kept clear under the words. */
const NEAR = 12;

export function arrange(room: Room, bike: BikeIn): Arranged {
  const { W, H, head, foot } = room;
  let short = room.short ?? head;
  const [left, right] = bike.wheels;
  const across = right.cx + right.rx - (left.cx - left.rx);
  const lowest = Math.max(left.cy + left.ry, right.cy + right.ry);
  const edgeAt = Math.min(bike.H, lowest + GROUND * Math.max(left.ry, right.ry));

  // as wide as the screen, or a little wider where only then the photo reaches both its sides
  const full = W / bike.W;
  const beside = BESIDE + MORE_BESIDE * Math.max(0, W - PHONE);
  const widest = Math.max(full, (W - 2 * beside) / across);
  const taken = foot + BUTTONS + (room.alone ? 0 : OVER_ROW + UNDER_ROW);
  const [least, most, gives] = room.alone
    ? [0, 0, 0]
    : [ROW_LEAST, Math.min(ROW_MOST, mostFor(W)), ROW_GIVES];

  /** The bike's size and the row's, with so much of the screen above the photo, for one that shows from here down. */
  const sized = (above: number, from: number) => {
    const tall = edgeAt - from;
    let k = widest;
    let wheel = Math.min(most, Math.max(least, 2 * bike.rim * k));
    const over = above + k * tall + wheel + taken - H;
    if (over > 0) {
      const give = BIKE_GIVES * k * tall + wheel - least;
      const share = Math.min(1, over / give);
      k *= 1 - BIKE_GIVES * share;
      wheel -= (wheel - least) * share;
      if (over > give) k = (H - above - wheel - taken) / tall;
      // a photo reaches both sides of the screen if the row can spare the height that takes
      const more = (full - k) * tall;
      if (more > 0 && more <= wheel - least + gives) {
        k = full;
        wheel -= more;
      }
    }
    return { k, wheel, spare: Math.max(0, H - above - k * tall - wheel - taken) };
  };

  // over the photo, if there is enough wall above the bike for what stands there; if not, above it
  let { k, wheel, spare } = sized(head, bike.top);
  const over = k * bike.top >= head - NEAR;
  let edge: number;
  let lost = 0;
  if (over) {
    let above = head;
    if (room.bar && k < full) {
      // up behind the bar, as far as it takes to reach both sides
      above = Math.min(head, Math.max(0, H - taken - least - full * (edgeAt - bike.top)));
      ({ k, wheel, spare } = sized(above, bike.top));
    }
    edge = above + k * (edgeAt - bike.top);
    const wall = Math.min(spare, Math.max(0, k * edgeAt - edge));
    edge = Math.min(edge + wall, room.cutOut ? Infinity : k * edgeAt);
    spare -= wall;
  } else {
    // one that is too tall for the screen loses some of the wall above the bike before anything gets smaller
    const tooTall = short + full * edgeAt + least + taken - H;
    lost = Math.min(WALL_GIVES * bike.top, Math.max(0, tooTall / full));
    ({ k, wheel, spare } = sized(short, lost));
    if (room.bar && k < full) {
      short = 0;
      ({ k, wheel, spare } = sized(short, lost));
    }
    edge = short + k * (edgeAt - lost);
  }
  const more = Math.min(spare, most - wheel);
  if (more > 0) {
    wheel += more;
    spare -= more;
  }

  const middle = (left.cx - left.rx + right.cx + right.rx) / 2;
  const slack = k < full ? W - k * bike.W : Math.min(0, W - k * bike.W);
  const x = slack > 0 ? slack / 2 : Math.min(0, Math.max(slack, W / 2 - k * middle));
  // the photo's sides are where a pixel of the screen begins, so that they are as sharp as the photo
  const from = over ? 0 : Math.ceil(short);
  edge = Math.floor(edge);
  return {
    k,
    x,
    y: over ? edge - k * edgeAt : short - k * lost,
    from,
    edge,
    left: slack > 0 ? Math.ceil(x) : 0,
    right: slack > 0 ? Math.floor(x + k * bike.W) : W,
    wheel,
    stand: edge + BUTTONS + OVER_ROW + spare / 2,
  };
}

/** The row where it stands beside the photo and over the words: its wheels' size, and where their top is. */
export function rowBeside({ W, H, foot }: Pick<Room, 'W' | 'H' | 'foot'>): Pick<Arranged, 'wheel' | 'stand'> {
  const free = H - foot;
  const wheel = Math.min(0.27 * W, Math.max(60, free - 2 * UNDER_ROW));
  return { wheel, stand: Math.max(8, (free - wheel) / 2) };
}
