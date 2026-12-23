/*
 * Where everything on the screen goes: how large the bike is, where its photo ends, and how large the
 * wheels in the row under it are.
 *
 * The photo ends a little above the ground its wheels stand on, and the wheels do not: what is below
 * that edge is tyre and rim alone, cut along the tyre's own outline, so the bike stands out of its photo
 * and on the same floor as the wheels to choose from. Where a tyre's outline is not known, the photo ends
 * under the wheels instead, as any photo would.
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
  /** Whether both tyres' outlines were made out, and can be cut along. */
  cut: boolean;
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
  /** Which wheels stand out of it, and the lowest that either reaches. */
  out: readonly [boolean, boolean];
  low: number;
  /** How large a wheel in the row is, and where its top is. */
  wheel: number;
  stand: number;
}

/** How far below the middle of a wheel the photo ends, in tyre radii: under that is no spoke to speak of. */
const EDGE_AT = 0.78;
const BESIDE = 12;
/** Between the bike's wheels and the row's, and between those and the words under them. */
const OVER_ROW = 12;
const UNDER_ROW = 14;
/** The two buttons on the photo's edge reach this far below it, whether a wheel does or not. */
const BUTTONS = 18;
/** The least and the most a wheel in the row is across, and how much under the least may be asked of it. */
export const ROW_LEAST = 84;
const ROW_GIVES = 14;
const ROW_MOST = 184;
/** How much smaller than the screen allows the bike may get, before the row gets as small as it can. */
const BIKE_GIVES = 0.13;
/** The bike may reach this far up into the space kept clear under the words. */
const NEAR = 12;

export function arrange(room: Room, bike: BikeIn): Arranged {
  const { W, H, head, foot } = room;
  const short = room.short ?? head;
  const [left, right] = bike.wheels;
  const across = right.cx + right.rx - (left.cx - left.rx);
  const lowest = Math.max(left.cy + left.ry, right.cy + right.ry);
  const whole = (w: Round) => w.cy + w.ry <= bike.H && w.cx - w.rx >= 0 && w.cx + w.rx <= bike.W;
  const edgeAt = Math.min(
    bike.H,
    bike.cut
      ? Math.max(left.cy + EDGE_AT * left.ry, right.cy + EDGE_AT * right.ry)
      : lowest + 0.14 * Math.max(left.ry, right.ry),
  );
  const outOf = (w: Round) => bike.cut && whole(w) && w.cy + w.ry > edgeAt;
  const out = [outOf(left), outOf(right)] as const;
  const lowAt = Math.max(edgeAt, ...bike.wheels.flatMap((w, i) => (out[i] ? [w.cy + w.ry] : [])));

  // as wide as the screen, or a little wider where only then the photo reaches both its sides
  const widest = Math.max(W / bike.W, (W - 2 * BESIDE) / across);
  const taken = foot + OVER_ROW + UNDER_ROW + (out[0] || out[1] ? 0 : BUTTONS);

  /** The bike's size and the row's, for a photo that shows from this height of it down. */
  const sized = (above: number, from: number) => {
    const tall = lowAt - from;
    let k = widest;
    let wheel = Math.min(ROW_MOST, Math.max(ROW_LEAST, 2 * bike.rim * k));
    const over = above + k * tall + wheel + taken - H;
    if (over > 0) {
      const give = BIKE_GIVES * k * tall + wheel - ROW_LEAST;
      const share = Math.min(1, over / give);
      k *= 1 - BIKE_GIVES * share;
      wheel -= (wheel - ROW_LEAST) * share;
      if (over > give) k = (H - above - wheel - taken) / tall;
      // a photo that does not reach the sides has a good deal of floor beside it, or none
      const sliver = (W / bike.W - k) * tall;
      if (sliver > 0 && sliver < ROW_GIVES) {
        k = W / bike.W;
        wheel -= sliver;
      }
    }
    return { k, wheel, spare: Math.max(0, H - above - k * tall - wheel - taken) };
  };

  // over the photo, if there is enough wall above the bike for what stands there; if not, above it
  let { k, wheel, spare } = sized(head, bike.top);
  const over = k * bike.top >= head - NEAR;
  let edge: number;
  if (over) {
    edge = head + k * (edgeAt - bike.top);
    const wall = Math.min(spare, Math.max(0, k * edgeAt - edge));
    edge = Math.min(edge + wall, k * edgeAt);
    spare -= wall;
  } else {
    ({ k, wheel, spare } = sized(short, 0));
    edge = short + k * edgeAt;
  }
  const more = Math.min(spare, ROW_MOST - wheel);
  if (more > 0) {
    wheel += more;
    spare -= more;
  }

  const middle = (left.cx - left.rx + right.cx + right.rx) / 2;
  const slack = W - k * bike.W;
  const x = slack > 0 ? slack / 2 : Math.min(0, Math.max(slack, W / 2 - k * middle));
  const low = edge + (lowAt > edgeAt ? k * (lowAt - edgeAt) : 0);
  const clear = Math.max(low, edge + BUTTONS);
  return {
    k,
    x,
    y: edge - k * edgeAt,
    from: over ? 0 : short,
    edge,
    left: Math.max(0, x),
    right: Math.min(W, x + k * bike.W),
    out,
    low,
    wheel,
    stand: clear + OVER_ROW + spare / 2,
  };
}
