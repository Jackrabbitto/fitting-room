import { createCanvas } from '@napi-rs/canvas';
import {
  RIM_EDGE_RADIUS_MM,
  SEGMENT_INPUT,
  SEGMENT_MASK,
  type BikeReading,
  type Segmenter,
  type Shape,
  type WheelReading,
} from '../../src/index.ts';

/*
 * A bike drawn in flat colours, with everything about it known: where its wheels are, and to the
 * pixel what stands in front of them. And a stand-in for the segmentation model that answers by
 * colour, so that what is checked is this repository's own work: where it asks, what it believes,
 * and what it does with the answers.
 */

export const SCENE = { W: 1500, H: 980, pxPerMm: 0.92, wheelbase: 980 };
export const RIM_DEPTH = 48;
export const TYRE_MM = 345;

/** The parts' colours. Each is far from the others, and from the wall and the wheels. */
export const COLOUR = {
  wall: [176, 182, 190],
  tyre: [26, 26, 28],
  rim: [50, 48, 46],
  ink: [226, 226, 226],
  spoke: [96, 98, 104],
  fork: [205, 60, 60],
  stay: [60, 66, 205],
  chainstay: [60, 150, 66],
  ring: [160, 118, 40],
  cassette: [128, 60, 20],
  mech: [175, 60, 175],
  tube: [96, 40, 150],
  changer: [40, 130, 140],
  print: [230, 120, 20],
  badge: [20, 170, 200],
  petal: [235, 70, 150],
  lawn: [90, 170, 40],
  valve: [0, 96, 190],
  brass: [222, 190, 110],
  door: [240, 240, 236],
  seam: [150, 150, 146],
  caliper: [38, 70, 60],
} as const;

type Name = keyof typeof COLOUR;
const css = (n: Name) => `rgb(${COLOUR[n].join(',')})`;

export interface Scene {
  px: Uint8ClampedArray;
  /** 1 wherever something stands in front of a wheel, or would in front of a larger one. */
  front: Uint8Array;
  bike: BikeReading;
  shape: Shape;
}

/** What else can be drawn. Without any of it the bike is on one flat colour, as its maker would picture it. */
export interface Extras {
  /** A wall that is darker towards one side, as the walls in photos are. */
  shaded?: boolean;
  /** A seat tube and a down tube, each a few millimetres clear of its tyre. */
  frame?: boolean;
  /** A front derailleur, half over the rear tyre. */
  changer?: boolean;
  /** Orange lettering along the front tyre's side wall. */
  print?: boolean;
  /** Knobs on both tyres, standing `KNOB.out` past the edge that is read. */
  knobs?: boolean;
  /** A blue badge printed on each rim, as wide as it is tall. */
  badge?: boolean;
  /** A petal over the back of the rear tyre, and past it. */
  petal?: boolean;
  /** Another, wholly on the rear rim. */
  fallen?: boolean;
  /** A lawn the wheels stand in, its blades coming up in front of both tyres. */
  lawn?: boolean;
  /** Gravel in place of the plain wall: grains of `GRAIN` photo pixels, each its own shade. */
  gravel?: boolean;
  /** A hedge in place of it: leaves lying over one another in sun and shade, each with its veins. */
  hedge?: boolean;
  /** A blue valve on each wheel, midway between two spokes, with a brass tip. */
  valve?: boolean;
  /** A white door with thin seams behind each wheel, its side and its foot in the opening. */
  door?: boolean;
  /** A brake caliper behind the front wheel, seen between its spokes. */
  caliper?: boolean;
}

/** How much lighter than its colour a shaded wall is at one side, and how much darker at the other. */
const SHADE = 5;
/** How large the gravel's grains are, in photo pixels. */
export const GRAIN = 3;
/** The knobs: how far out past the tyre's edge they stand, in millimetres, and how many go round it. */
export const KNOB = { out: 4, round: 220 };

/** Where the lettering is on the front tyre: its first direction and its last, and how far out, in millimetres. */
export const PRINT = { from: -0.95, to: -0.45, low: 326, high: 336 };
/** The petal: its middle, and half its length and half its width, in millimetres from the rear hub. */
export const PETAL = { x: -300, y: 172, long: 26, wide: 14 };
/** The one on the rim, in the same terms. */
export const FALLEN = { x: -220, y: -184, long: 17, wide: 12 };
/** The badge: half its size, and the direction from the hub it is in. */
export const BADGE = { half: 13, way: 2.38 };
/** The valve: the direction it is in, as a canvas turns, and how far in from the rim it and its tip reach. */
export const VALVE = { way: (12.5 * Math.PI) / 12 + 0.11, long: 34, tip: 41 };
/**
 * The door: how far its side is to the right of the hub, leaning by this much, and its foot below it;
 * and three thin seams, how far above the hub each is where it meets the side, falling by `fall`.
 */
export const DOOR = { side: 96, lean: 0.12, foot: 128, seams: [196, 128, -92], fall: 0.08, seam: 3.4 };
/** The caliper: where its middle is from the front hub, and half its size, in millimetres. */
export const CALIPER = { x: -104, y: 84, wide: 22, high: 32 };
/** How far below the hubs the lawn's surface is, and how far its blades come up, in millimetres. */
export const LAWN = { low: 336, tips: 318 };

/**
 * @param facesLeft draw the bike pointing left, as seen from its other side
 * @param size      the drawing's size, where it needs more room round the bike
 */
export function scene(
  facesLeft = false,
  slant: Shape = { q: 0.93, phi: 0.3 },
  { W, H }: { W: number; H: number } = SCENE,
  extras: Extras = {},
): Scene {
  const { pxPerMm: k, wheelbase } = SCENE;
  const rear = [(W - wheelbase * k) / 2, 560] as const;
  const layer = () => {
    const c = createCanvas(W, H).getContext('2d');
    if (facesLeft) {
      c.translate(W, 0);
      c.scale(-1, 1);
    }
    // squeezed about the picture's middle, as a wheel seen from one side is
    const s = slant.q - 1;
    const x = Math.cos(slant.phi) * (facesLeft ? -1 : 1);
    const y = Math.sin(slant.phi);
    c.translate(W / 2, H / 2);
    c.transform(1 + s * x * x, s * x * y, s * x * y, 1 + s * y * y, 0, 0);
    c.translate(-W / 2, -H / 2);
    c.lineCap = 'round';
    return c;
  };
  type Pen = ReturnType<typeof layer>;
  const at = (hub: number, mx: number, my: number): [number, number] => [
    rear[0] + (hub + mx) * k,
    rear[1] - my * k,
  ];
  const bar = (
    c: Pen,
    name: Name,
    hub: number,
    from: [number, number],
    to: [number, number],
    w0: number,
    w1: number,
  ) => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const nx = -(to[1] - from[1]) / len;
    const ny = (to[0] - from[0]) / len;
    c.fillStyle = css(name);
    c.beginPath();
    c.moveTo(...at(hub, from[0] + (nx * w0) / 2, from[1] + (ny * w0) / 2));
    c.lineTo(...at(hub, to[0] + (nx * w1) / 2, to[1] + (ny * w1) / 2));
    c.lineTo(...at(hub, to[0] - (nx * w1) / 2, to[1] - (ny * w1) / 2));
    c.lineTo(...at(hub, from[0] - (nx * w0) / 2, from[1] - (ny * w0) / 2));
    c.fill();
    disc(c, name, hub, from[0], from[1], w0 / 2);
  };
  const disc = (c: Pen, name: Name, hub: number, x: number, y: number, r: number) => {
    c.fillStyle = css(name);
    c.beginPath();
    c.arc(...at(hub, x, y), r * k, 0, Math.PI * 2);
    c.fill();
  };

  const wheels = layer();
  wheels.save();
  wheels.setTransform(1, 0, 0, 1, 0, 0);
  wheels.fillStyle = css('wall');
  wheels.fillRect(0, 0, W, H);
  if (extras.shaded) {
    const shade = wheels.createLinearGradient(0, 0, W, 0);
    for (const [at, by] of [
      [0, SHADE],
      [1, -SHADE],
    ])
      // prettier-ignore
      shade.addColorStop(at, `rgb(${COLOUR.wall.map((v) => v + by).join(',')})`);
    wheels.fillStyle = shade;
    wheels.fillRect(0, 0, W, H);
  }
  if (extras.gravel) {
    const ground = wheels.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = Math.sin(Math.floor(x / GRAIN) * 12.9898 + Math.floor(y / GRAIN) * 78.233) * 43758.5453;
        for (let c = 0; c < 3; c++) ground.data[(y * W + x) * 4 + c] += 40 * (v - Math.floor(v)) - 20;
      }
    }
    wheels.putImageData(ground, 0, 0);
  }
  if (extras.hedge) {
    for (let i = 0; i < 1500; i++) {
      const some = (n: number) => {
        const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
        return v - Math.floor(v);
      };
      const long = 24 + 44 * some(1);
      const wide = long * (0.45 + 0.2 * some(2));
      const lit = 0.35 + 0.95 * some(3);
      const green = (by: number) => `rgb(${[118, 158, 46].map((v) => Math.round(v * lit * by)).join(',')})`;
      wheels.save();
      wheels.translate(some(4) * W, some(5) * H);
      wheels.rotate(some(6) * Math.PI * 2);
      wheels.fillStyle = green(1);
      wheels.beginPath();
      wheels.ellipse(0, 0, long, wide, 0, 0, Math.PI * 2);
      wheels.fill();
      wheels.clip();
      wheels.strokeStyle = green(some(7) < 0.5 ? 0.72 : 1.3);
      wheels.lineWidth = 2;
      for (let v = -4; v <= 4; v++) {
        wheels.beginPath();
        wheels.moveTo((v * long) / 5, 0);
        wheels.lineTo((v * long) / 5 + long * 0.3, wide);
        wheels.moveTo((v * long) / 5, 0);
        wheels.lineTo((v * long) / 5 + long * 0.3, -wide);
        wheels.stroke();
      }
      wheels.restore();
    }
  }
  wheels.restore();
  for (const hub of [0, wheelbase]) {
    const [cx, cy] = at(hub, 0, 0);
    if (extras.door) {
      const { side, lean, foot, seams, fall, seam } = DOOR;
      wheels.fillStyle = css('door');
      wheels.beginPath();
      wheels.moveTo(...at(hub, -400, 400));
      wheels.lineTo(...at(hub, side + lean * 400, 400));
      wheels.lineTo(...at(hub, side - lean * foot, -foot));
      wheels.lineTo(...at(hub, -400, -foot));
      wheels.fill();
      wheels.strokeStyle = css('seam');
      wheels.lineCap = 'butt';
      wheels.lineWidth = seam * k;
      for (const y of seams) {
        wheels.beginPath();
        wheels.moveTo(...at(hub, -260, y + fall * 260));
        const end = side + lean * y - 16; // clear of the side, which leans
        wheels.lineTo(...at(hub, end, y - fall * end));
        wheels.stroke();
      }
    }
    if (extras.caliper && hub) {
      const { x, y, wide, high } = CALIPER;
      wheels.fillStyle = css('caliper');
      wheels.fillRect(...at(hub, x - wide, y + high), 2 * wide * k, 2 * high * k);
    }
    const ring = (name: Name, outer: number, innerR: number, a0 = 0, a1 = Math.PI * 2) => {
      wheels.strokeStyle = css(name);
      wheels.lineCap = 'butt';
      wheels.lineWidth = (outer - innerR) * k;
      wheels.beginPath();
      wheels.arc(cx, cy, ((outer + innerR) / 2) * k, a0, a1);
      wheels.stroke();
    };
    wheels.strokeStyle = css('spoke');
    wheels.lineWidth = 2.2 * k;
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12 + 0.11;
      const b = a + (i % 2 ? 0.5 : -0.5);
      wheels.beginPath();
      wheels.moveTo(cx + Math.cos(b) * 24 * k, cy + Math.sin(b) * 24 * k);
      wheels.lineTo(cx + Math.cos(a) * 275 * k, cy + Math.sin(a) * 275 * k);
      wheels.stroke();
    }
    if (extras.valve) {
      const rim = RIM_EDGE_RADIUS_MM - RIM_DEPTH;
      for (const [name, from, to, width] of [
        ['valve', rim + 5, rim - VALVE.long, 6],
        ['brass', rim - VALVE.long, rim - VALVE.tip, 3.6],
      ] as const) {
        wheels.strokeStyle = css(name);
        wheels.lineCap = 'butt';
        wheels.lineWidth = width * k;
        wheels.beginPath();
        wheels.moveTo(cx + Math.cos(VALVE.way) * from * k, cy + Math.sin(VALVE.way) * from * k);
        wheels.lineTo(cx + Math.cos(VALVE.way) * to * k, cy + Math.sin(VALVE.way) * to * k);
        wheels.stroke();
      }
    }
    ring('tyre', TYRE_MM, RIM_EDGE_RADIUS_MM - 1);
    if (extras.knobs) {
      const step = (Math.PI * 2) / KNOB.round;
      for (let i = 0; i < KNOB.round; i++)
        ring('tyre', TYRE_MM + KNOB.out, TYRE_MM - 1, i * step, (i + 0.6) * step);
    }
    ring('rim', RIM_EDGE_RADIUS_MM, RIM_EDGE_RADIUS_MM - RIM_DEPTH);
    // lettering, three blocks round the rim
    for (const a of [0.9, 3.0, 5.1])
      ring('ink', RIM_EDGE_RADIUS_MM - 12, RIM_EDGE_RADIUS_MM - 36, a, a + 0.42);
    if (extras.print && hub) {
      // a dozen letters with gaps between them; a canvas turns the other way to a protractor
      for (let i = 0; i < 12; i++) {
        const a = PRINT.from + ((PRINT.to - PRINT.from) * i) / 12;
        ring('print', PRINT.high, PRINT.low, -a - 0.028, -a);
      }
    }
    if (extras.badge) {
      // with a sign in it, in the rim's own colour
      const out = RIM_EDGE_RADIUS_MM - RIM_DEPTH / 2;
      wheels.save();
      wheels.translate(cx, cy);
      wheels.rotate(Math.PI / 2 - BADGE.way);
      wheels.fillStyle = css('badge');
      wheels.fillRect(-BADGE.half * k, -(out + BADGE.half) * k, 2 * BADGE.half * k, 2 * BADGE.half * k);
      wheels.fillStyle = css('rim');
      wheels.fillRect(-BADGE.half * k, -(out + 2) * k, 2 * BADGE.half * k, 4 * k);
      wheels.restore();
    }
    disc(wheels, 'spoke', hub, 0, 0, 24);
  }

  const parts = layer();
  disc(parts, 'cassette', 0, 0, 0, 56);
  bar(parts, 'mech', 0, [6, -52], [22, -190], 40, 34);
  // the chain, link by link, on the bottom of the cassette's cogs and round the ring
  for (const [from, to] of [
    [
      [14, 44],
      [403, 24],
    ],
    [
      [26, -196],
      [403, -168],
    ],
  ]) {
    const n = 34;
    for (let i = 0; i <= n; i++) {
      parts.fillStyle = i % 2 ? 'rgb(214,196,120)' : 'rgb(58,48,14)';
      const [x, y] = at(0, from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n);
      parts.beginPath();
      parts.ellipse(x, y, 7 * k, 4.3 * k, 0, 0, Math.PI * 2);
      parts.fill();
    }
  }
  bar(parts, 'chainstay', 0, [0, 0], [403, -72], 24, 32);
  bar(parts, 'stay', 0, [0, 0], [360 * Math.cos(0.9), 360 * Math.sin(0.9)], 22, 26);
  disc(parts, 'ring', 0, 403, -72, 98);
  if (extras.frame) {
    bar(parts, 'tube', 0, [403, -72], [262, 404], 32, 32);
    bar(parts, 'tube', 0, [403, -72], [wheelbase - 140, 395], 40, 40);
    disc(parts, 'ring', 0, 403, -72, 98);
  }
  if (extras.changer) bar(parts, 'changer', 0, [344, 50], [350, 86], 58, 58);
  bar(parts, 'fork', wheelbase, [0, 0], [-162, 350], 22, 50);
  for (const petal of [extras.petal && PETAL, extras.fallen && FALLEN]) {
    if (!petal) continue;
    parts.fillStyle = css('petal');
    parts.beginPath();
    parts.ellipse(...at(0, petal.x, petal.y), petal.long * k, petal.wide * k, 0.5, 0, Math.PI * 2);
    parts.fill();
  }
  if (extras.lawn) {
    parts.fillStyle = css('lawn');
    const [, top] = at(0, 0, -LAWN.low);
    parts.fillRect(-W, top, 3 * W, H);
    for (let mm = -400; mm < wheelbase + 400; mm += 15) {
      parts.beginPath();
      parts.moveTo(...at(0, mm - 3, -LAWN.low - 2));
      parts.lineTo(...at(0, mm + 1, -LAWN.tips - (mm % 2 ? 0 : 5)));
      parts.lineTo(...at(0, mm + 3, -LAWN.low - 2));
      parts.fill();
    }
  }

  const over = parts.canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const under = wheels.canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const px = new Uint8ClampedArray(under);
  const front = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const a = over[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) px[i * 4 + c] = under[i * 4 + c] * (1 - a) + over[i * 4 + c] * a;
    if (a > 0.5) front[i] = 1;
  }

  // where the drawing's own transform puts the hubs
  const place = (hub: number): [number, number] => {
    const s = slant.q - 1;
    const x = Math.cos(slant.phi) * (facesLeft ? -1 : 1);
    const y = Math.sin(slant.phi);
    const [hx, hy] = at(hub, 0, 0);
    const u = hx - W / 2;
    const v = hy - H / 2;
    const gx = (1 + s * x * x) * u + s * x * y * v + W / 2;
    const gy = s * x * y * u + (1 + s * y * y) * v + H / 2;
    return [facesLeft ? W - gx : gx, gy];
  };
  const reading = (hub: number): WheelReading => {
    const [cx, cy] = place(hub);
    const ring = (mm: number) => ({ cx, cy, r: mm * k, support: 0.9, strength: 20 });
    return {
      shape: slant,
      inner: ring(RIM_EDGE_RADIUS_MM - RIM_DEPTH),
      tyre: ring(TYRE_MM),
      between: [ring(RIM_EDGE_RADIUS_MM)],
    };
  };
  const [a, b] = [reading(0), reading(wheelbase)];
  return { px, front, shape: slant, bike: facesLeft ? { left: b, right: a } : { left: a, right: b } };
}

/**
 * Answers as the model does, but by colour: the thing at a point is everything of its colour that
 * is joined to it. The other three answers are the kind of wrong the real one gives: the whole
 * wheel, a scrap, and nothing.
 *
 * @param runsIn fill narrow gaps in what is found, as the real model does between a tyre and a tube
 */
export function colourSegmenter({ runsIn = false } = {}): Segmenter<Float32Array> & { asked: number } {
  const n = SEGMENT_INPUT * SEGMENT_INPUT;
  const M = SEGMENT_MASK;
  const cell = SEGMENT_INPUT / M;
  return {
    asked: 0,
    look: (rgb) => Promise.resolve(rgb),
    ask(rgb, points, labels) {
      this.asked++;
      const masks = new Float32Array(4 * M * M).fill(-8);
      const colour = (i: number, j: number, c: number) =>
        rgb[
          c * n +
            Math.min(SEGMENT_INPUT - 1, Math.floor((j + 0.5) * cell)) * SEGMENT_INPUT +
            Math.min(SEGMENT_INPUT - 1, Math.floor((i + 0.5) * cell))
        ];
      points.forEach((p, q) => {
        if (!labels[q]) return;
        const i0 = Math.min(M - 1, Math.max(0, Math.floor(p[0] / cell)));
        const j0 = Math.min(M - 1, Math.max(0, Math.floor(p[1] / cell)));
        const want = [0, 1, 2].map((c) => colour(i0, j0, c));
        const like = (i: number, j: number) =>
          [0, 1, 2].every((c) => Math.abs(colour(i, j, c) - want[c]) < 34);
        const queue = [j0 * M + i0];
        const seen = new Uint8Array(M * M);
        seen[queue[0]] = 1;
        while (queue.length) {
          const at = queue.pop() as number;
          masks[at] = 8;
          const i = at % M;
          const j = (at / M) | 0;
          for (const [di, dj] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const u = i + di;
            const v = j + dj;
            if (u < 0 || v < 0 || u >= M || v >= M || seen[v * M + u]) continue;
            seen[v * M + u] = 1;
            if (like(u, v)) queue.push(v * M + u);
          }
        }
      });
      if (runsIn) {
        const reach = 3;
        const grown = (v: Uint8Array, to: 0 | 1) =>
          v.map((_, at) => {
            for (let dj = -reach; dj <= reach; dj++)
              for (let di = -reach; di <= reach; di++) {
                const i = (at % M) + di;
                const j = ((at / M) | 0) + dj;
                if (i >= 0 && j >= 0 && i < M && j < M && v[j * M + i] === to) return to;
              }
            return v[at];
          });
        const found = Uint8Array.from({ length: M * M }, (_, at) => (masks[at] > 0 ? 1 : 0));
        grown(grown(found, 1), 0).forEach((on, at) => (masks[at] = on ? 8 : -8));
      }
      for (let j = 0; j < M; j++) {
        for (let i = 0; i < M; i++) {
          if (Math.hypot(i - M / 2, j - M / 2) < M * 0.35) masks[M * M + j * M + i] = 8;
          if (Math.hypot(i - M / 2, j - M / 2) < 5) masks[2 * M * M + j * M + i] = 8;
        }
      }
      return Promise.resolve({ masks, iou: new Float32Array([0.9, 0.93, 0.7, 0.4]) });
    },
  };
}
