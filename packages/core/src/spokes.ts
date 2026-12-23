/*
 * The spokes and the valve of the wheel in a photo, found so that they can be taken out.
 *
 * A spoke is a thin straight line from near the hub to the rim, unlike what lies either side of it.
 * Through leaves there are a great many of those. What tells a spoke from a vein is that a rim is
 * drilled evenly: where spokes meet it they stand like the teeth of a comb, and the valve is midway
 * between two of them. A wheel laced some other way gives no comb that is sure of itself, and then
 * the best lines are taken as they come.
 */

type RGB = [number, number, number];

/**
 * What shows through a wheel, in round space: photo pixels from the hub along the wheel's long axis,
 * with its short axis drawn out to match.
 */
export interface Opening {
  grey(ux: number, uy: number): number;
  colour(ux: number, uy: number): RGB;
  /** Whether something in front of the wheel hides a place, or the photo ends before it. */
  hidden(ux: number, uy: number): boolean;
  /** How many times wider a line that runs this way is here than in the photo. */
  widen(psi: number): number;
  /** The rim's inner edge, and how far out the bike's own hub is kept. */
  inner: number;
  keep: number;
  /** Photo pixels to a millimetre. */
  k: number;
  /** The wheel's short axis in the photo, as a share of its long one. */
  q: number;
}

/** A line across the wheel: which way it runs, outward, and how far to the side of the centre it passes. */
interface Line {
  psi: number;
  d: number;
}

/** A strip to take out: how far either side of its line, and from where to where along it. */
export interface Strip extends Line {
  half: number;
  /** Measured from where the line comes nearest the centre. */
  from: number;
  to: number;
}

const RAD = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const median = (v: number[]) => {
  v.sort((p, q) => p - q);
  return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : 0;
};

/** Where along a line the wheel's radius is this, going outward. */
const alongAt = (r: number, d: number) => Math.sqrt(Math.max(0, r * r - d * d));

/**
 * How like a spoke a line looks between two places along it. A silver spoke can be brighter than the
 * wall behind it at the top and darker than the ground at the bottom, so each third is judged on its
 * own.
 */
function likeSpoke({ grey, hidden, widen, k }: Opening, { psi, d }: Line, from: number, to: number) {
  const c = Math.cos(psi);
  const s = Math.sin(psi);
  const side = Math.max(2.2, 3.4 * k) * widen(psi);
  const step = Math.max(1.5, (to - from) / 60);
  const sums = [0, 0, 0];
  const counts = [0, 0, 0];
  for (let l = from; l <= to; l += step) {
    const ux = c * l - s * d;
    const uy = s * l + c * d;
    if (hidden(ux, uy)) continue;
    const here = grey(ux, uy);
    // unlike both sides, the same way
    const u = here - grey(ux - s * side, uy + c * side);
    const v = here - grey(ux + s * side, uy - c * side);
    const ridge = u > 0 && v > 0 ? Math.min(u, v) : u < 0 && v < 0 ? Math.max(u, v) : 0;
    const third = Math.min(2, Math.floor((3 * (l - from)) / (to - from + 1e-6)));
    sums[third] += clamp(ridge, -45, 45);
    counts[third]++;
  }
  let total = 0;
  let used = 0;
  for (let t = 0; t < 3; t++) {
    if (counts[t] < 4) continue;
    total += Math.abs(sums[t] / counts[t]);
    used++;
  }
  return used ? (total / used) * (used === 1 ? 0.7 : 1) : 0;
}

/** Every line across the wheel that a spoke could lie on, and how like one each looks. */
interface Lines {
  /** `nPsi` directions by `nD` distances from the centre, `step` apart. */
  score: Float32Array;
  nPsi: number;
  nD: number;
  step: number;
  /** Between where and where, out from the centre, they were looked at. */
  from: number;
  to: number;
  /** What a line with no spoke on it scores. */
  usual: number;
}

/** @param nPsi how many directions to look in: a rim's drilling shows in half as many as a spoke needs */
function everyLine(view: Opening, nPsi: number): Lines {
  const { inner, keep, k, q } = view;
  // Spokes leave the hub from two flanges, some way either side of the wheel's own plane. From an
  // angle each set is seen shifted to its side, so its lines pass further from the centre.
  const offMm = 34 + 30 * Math.max(0, Math.sqrt(Math.max(0, 1 - q * q)) / q - 0.35);
  const from = Math.max(keep, 40 * k, (offMm + 6) * k) + 2;
  const to = inner - 4 * k;
  const step = Math.max(0.75, 1.4 * k);
  const nD = 2 * Math.floor((offMm * k) / step) + 1;
  const score = new Float32Array(nPsi * nD);
  const lines = { score, nPsi, nD, step, from, to, usual: 0 };
  for (let i = 0; i < score.length; i++) {
    const line = lineAt(lines, i);
    score[i] = likeSpoke(view, line, alongAt(from, line.d), alongAt(to, line.d));
  }
  return { ...lines, usual: median(Array.from(score).filter((_, i) => i % 7 === 0)) };
}

const lineAt = ({ nPsi, nD, step }: Lines, i: number): Line => ({
  psi: (2 * Math.PI * Math.floor(i / nD)) / nPsi,
  d: ((i % nD) - (nD - 1) / 2) * step,
});

/** The direction from the hub of the place where a line is this far out. */
const wayAt = ({ psi, d }: Line, r: number) => psi + Math.asin(clamp(d / r, -1, 1));

/** How a rim is drilled: how many holes, evenly spaced, and in which direction from the hub each is seen. */
interface Drilling {
  holes: number;
  /** The direction of a hole, in radians, or halfway between two of them. */
  way(hole: number): number;
  /**
   * Where the hub is, as the rim's own middle sees it. The holes are behind the edge that is read, by
   * half the rim's width, and from an angle that moves them all one way; so does the nearness of a
   * camera held close.
   */
  hub: readonly [number, number];
}

/** The numbers of holes rims are made with. */
const HOLES = [16, 18, 20, 21, 24, 28, 32];
/** Directions round the rim, two to a degree. */
const WAYS = 720;
/**
 * How far the holes may be moved, in degrees at the rim, for a wheel seen square-on and for one from
 * an angle. The founder's three photos from an angle needed up to 8.
 */
const MOVED = [2, 9] as const;
/**
 * How sure a drilling has to be: by how many times the usual scatter its holes' lines beat the rest.
 * With each of 44 makers' wheelsets put on three photos the right number of holes was read on 228 of
 * 252 wheels and a wrong one on none. Those laced in threes came to 5.4 at most.
 */
const SURE = 6.4;

/** Reads how the rim is drilled from the lines that meet it, or says it cannot. */
function drillingOf(lines: Lines, inner: number, q: number): Drilling | null {
  // the best line that meets the rim in each direction, against those about it: half the picture may
  // be busier than the other half
  const best = new Float32Array(WAYS);
  for (let i = 0; i < lines.score.length; i++) {
    const w = (Math.round((wayAt(lineAt(lines, i), inner) / (2 * Math.PI)) * WAYS) + 2 * WAYS) % WAYS;
    best[w] = Math.max(best[w], lines.score[i]);
  }
  const root = best.map(Math.sqrt);
  const over = root.map((v, w) => {
    if (!v) return 0;
    let about = 0;
    for (let d = -20; d <= 20; d++) about += root[(w + d + WAYS) % WAYS];
    return v - about / 41;
  });
  const tooth = over.map((v, w) => Math.max(v, over[(w + 1) % WAYS], over[(w + WAYS - 1) % WAYS]));
  const mean = tooth.reduce((t, v) => t + v, 0) / WAYS;
  const scatter = Math.sqrt(tooth.reduce((t, v) => t + (v - mean) ** 2, 0) / WAYS);
  if (!(scatter > 0)) return null;

  const sin = Float32Array.from({ length: WAYS }, (_, w) => Math.sin((2 * Math.PI * w) / WAYS));
  const most = q > 0.97 ? MOVED[0] : MOVED[1];
  let sure = SURE;
  let found: { holes: number; first: number; a: number; b: number } | null = null;
  for (const holes of HOLES) {
    const apart = WAYS / holes;
    for (let first = 0; first < apart; first++)
      for (let a = -most; a <= most; a++)
        for (let b = -most; b <= most; b++) {
          if (a * a + b * b > most * most) continue;
          let sum = 0;
          for (let i = 0; i < holes; i++) {
            const w = first + i * apart;
            const at = Math.round(w) % WAYS;
            const moved = 2 * (a * sin[at] + b * sin[(at + WAYS / 4) % WAYS]);
            sum += tooth[(Math.round(w + moved) + WAYS) % WAYS];
          }
          const so = ((sum / holes - mean) / scatter) * Math.sqrt(holes);
          if (so <= sure) continue;
          sure = so;
          found = { holes, first, a, b };
        }
  }
  if (!found) return null;
  const { holes, first, a, b } = found;
  return {
    holes,
    way: (hole) => {
      const w = ((first + (hole * WAYS) / holes) * 2 * Math.PI) / WAYS;
      return w + (a * Math.sin(w) + b * Math.cos(w)) * RAD;
    },
    hub: [-a * RAD * inner, b * RAD * inner],
  };
}

/** How far from where a hole should be its spoke is looked for, in degrees at the rim. */
const ASTRAY = 3;
/** How far to the side of a hub a spoke can pass: its flange has a size, and stands out from the wheel's plane. */
const FLANGE_MM = { radius: 34, out: 38 };
/** A second line from a hole goes as well if it is this nearly as likely as the best. */
const AS_LIKELY = 0.8;
/** But not across the brake disc, which has enough strips taken out of it already. */
const DISC_MM = 85;

/**
 * The spokes of a rim whose drilling is known: the best line from each hole, where any shows. It runs
 * to the hub as the rim sees it, which from an angle is some way from the rim's own centre.
 *
 * Where a leaf's edge does as well as the spoke, both are given: a strip of ground filled with the
 * ground beside it is not missed, a spoke left standing is.
 *
 * @returns each line, and from where along it
 */
function spokesTo(
  view: Opening,
  { usual }: Lines,
  { holes, way, hub }: Drilling,
): (Line & { from: number })[] {
  const { inner, keep, k, q, widen } = view;
  const found: (Line & { from: number })[] = [];
  for (let h = 0; h < holes; h++) {
    const lines: (Line & { score: number; mid: number })[] = [];
    for (let off = -ASTRAY; off <= ASTRAY; off += 0.25) {
      const w = way(h) + off * RAD;
      const x = inner * Math.cos(w);
      const y = inner * Math.sin(w);
      const straight = Math.atan2(y - hub[1], x - hub[0]);
      const far = Math.hypot(x - hub[0], y - hub[1]);
      // how far a flange stands out is seen across the wheel's short axis, and not along it
      const leans = Math.sqrt(Math.max(0, 1 - 1 / widen(straight) ** 2)) / q;
      const reach = (FLANGE_MM.radius + FLANGE_MM.out * leans) * k;
      for (let aside = -reach; aside <= reach; aside += Math.max(0.75, 1.4 * k)) {
        const psi = straight - Math.asin(aside / far);
        const d = Math.cos(psi) * y - Math.sin(psi) * x;
        const from = Math.max(alongAt(keep + 2, d), nearest(hub, psi) + 40 * k);
        const like = likeSpoke(view, { psi, d }, from, alongAt(inner - 4 * k, d));
        const score = like * (1 - 0.4 * (off / ASTRAY) ** 2);
        if (score > Math.max(2, 1.6 * usual))
          lines.push({ psi, d, score, mid: (off * RAD * inner + aside) / 2 });
      }
    }
    lines.sort((p, q) => q.score - p.score);
    const [best] = lines;
    if (!best) continue;
    found.push({ psi: best.psi, d: best.d, from: nearest(hub, best.psi) - 10 * k }); // to its flange
    const next = lines.find(({ mid }) => Math.abs(mid - best.mid) > 5 * k);
    if (next && next.score > AS_LIKELY * best.score)
      found.push({ psi: next.psi, d: next.d, from: nearest(hub, next.psi) + DISC_MM * k });
  }
  return found;
}

/** Where along a line in this direction it comes nearest a point. */
const nearest = ([x, y]: readonly [number, number], psi: number) => Math.cos(psi) * x + Math.sin(psi) * y;

/** The likeliest spokes where no drilling is to be made out: the best lines, each spoke once. */
function likeliest(lines: Lines, k: number): Line[] {
  const { score, usual, from, to } = lines;
  const order = Array.from(score.keys())
    .filter((i) => score[i] > Math.max(3.2, usual * 3))
    .sort((p, q) => score[q] - score[p]);
  const found: (Line & { score: number })[] = [];
  const round = (g: number) => {
    const a = Math.abs(g) % (2 * Math.PI);
    return a > Math.PI ? 2 * Math.PI - a : a;
  };
  for (const i of order) {
    // A wheel has at most a few dozen, all much alike: stop where the scores fall away.
    if (found.length >= 28) break;
    if (found.length >= 8 && score[i] < 0.45 * found[Math.min(9, found.length - 1)].score) break;
    const line = lineAt(lines, i);
    // The same spoke again runs beside one already found the whole way. Two spokes that meet at
    // the rim part company toward the hub.
    const same = found.some((f) => {
      const gap = (r: number) => round(wayAt(f, r) - wayAt(line, r)) * r;
      const near = gap(from + 0.15 * (to - from));
      const mid = gap((from + to) / 2);
      const far = gap(to);
      const wide = 4.6 * k + 1.2;
      return (mid < wide && (near < wide || far < wide)) || Math.min(near, far) + mid < wide;
    });
    if (!same) found.push({ ...line, score: score[i] });
  }
  return found;
}

/**
 * Valves, in millimetres in from the rim. On the makers' pictures of 44 wheels they reach 23 to 46 in,
 * so one is judged between `from` and `to`, and is taken out as far as `out` however little of it was
 * seen. What still stands out from `past` to `end` is a post or a strut.
 */
const VALVE_MM = { from: 3, to: 30, out: 50, past: 50, end: 76 };
/** A thing stands out when it differs from both its sides by this share of how bright they are, and by `LEAST`. */
const CONTRAST = 0.05;
const LEAST = 1.5;
/** How much of its length has to, and how many of the likeliest go. */
const VALVE = { share: 0.4, most: 5 };

/**
 * The valve: a stub in from the rim, thicker than a spoke, often of a colour of its own, and pointing
 * at the hub. It is midway between two spokes on nearly every wheel, and never near one. Something in
 * the background can look as much like a valve, and among leaves many things do, so the next likeliest
 * go too: a bit of wall filled with the wall beside it is not missed, a second valve would be.
 */
function valves(view: Opening, drilling: Drilling | null): Strip[] {
  const { colour, hidden, widen, inner, k } = view;
  const [hx, hy] = drilling?.hub ?? [0, 0];
  const apart = (p: RGB, q: RGB) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / Math.sqrt(3);
  const bright = ([r, g, b]: RGB) => 0.3 * r + 0.59 * g + 0.11 * b;
  const look = (way: number) => {
    const px = inner * Math.cos(way);
    const py = inner * Math.sin(way);
    const psi = Math.atan2(py - hy, px - hx);
    const c = Math.cos(psi);
    const s = Math.sin(psi);
    const wide = widen(psi);
    const near = Math.max(1.4 * k, 0.6) * wide;
    const side = Math.max(6.5 * k, 3.2) * wide;
    /** How many times over it stands out this far in, all the way across, or nothing where that is hidden. */
    const stands = (mm: number): number | null => {
      const x = px - c * mm * k;
      const y = py - s * mm * k;
      const across = (o: number): [number, number] => [x - s * o, y + c * o];
      if ([-side, 0, side].some((o) => hidden(...across(o)))) return null;
      const p = colour(...across(side));
      const q = colour(...across(-side));
      const unlike = Math.min(
        ...[-near, 0, near].map((o) => {
          const mid = colour(...across(o));
          return Math.min(apart(mid, p), apart(mid, q));
        }),
      );
      return (unlike - 0.4 * apart(p, q)) / Math.max(LEAST, (CONTRAST * (bright(p) + bright(q))) / 2);
    };
    /** How much of a stretch stands out, and by how much on average, if half of it can be seen. */
    const over = (from: number, to: number) => {
      const seen: number[] = [];
      for (let mm = from; mm < to; mm++) {
        const v = stands(mm);
        if (v !== null) seen.push(v);
      }
      if (seen.length < (to - from) / 2) return { share: 0, by: 0 };
      return {
        share: seen.filter((v) => v > 1).length / seen.length,
        by: seen.reduce((t, v) => t + Math.max(0, v), 0) / seen.length,
      };
    };
    return { way, psi, d: c * hy - s * hx, wide, over };
  };
  const ways: number[] = [];
  if (drilling) {
    const between = (2 * Math.PI) / drilling.holes;
    for (let h = 0; h < drilling.holes; h++)
      for (let part = 1 / 3; part <= 2 / 3; part += (0.5 * RAD) / between) ways.push(drilling.way(h + part));
  } else for (let way = 0; way < 2 * Math.PI; way += 0.5 * RAD) ways.push(way);
  const stubs = ways
    .map(look)
    .map((stub) => ({ ...stub, ...stub.over(VALVE_MM.from, VALVE_MM.to) }))
    .filter(({ share }) => share >= VALVE.share)
    .sort((p, q) => q.share - p.share || q.by - p.by);
  const found: typeof stubs = [];
  for (const stub of stubs) {
    if (found.length >= VALVE.most) break;
    if (found.some((v) => Math.cos(v.way - stub.way) > Math.cos(8 * RAD))) continue;
    if (stub.over(VALVE_MM.past, VALVE_MM.end).share < 0.75) found.push(stub);
  }
  return found.map(({ psi, d, wide }) => ({
    psi,
    d,
    half: (4.8 * k + 1) * wide,
    from: alongAt(inner, d) - VALVE_MM.out * k,
    to: alongAt(inner + 1, d),
  }));
}

/** Everything of the old wheel that crosses its opening, as strips to take out. */
export function oldSpokes(view: Opening): { spokes: Strip[]; valves: Strip[]; holes: number | null } {
  const { inner, k, q, widen } = view;
  const lines = everyLine(view, 720);
  const drilling = drillingOf(lines, inner, q);
  const spokes = drilling
    ? spokesTo(view, lines, drilling)
    : likeliest(everyLine(view, 1440), k).map(({ psi, d }) => ({ psi, d, from: 0 }));
  return {
    spokes: spokes.map(({ psi, d, from }) => ({
      psi,
      d,
      half: (1.7 * k + 0.8) * widen(psi), // half a spoke, and the blur at its edges
      from,
      to: alongAt(inner + 1, d),
    })),
    valves: valves(view, drilling),
    holes: drilling?.holes ?? null,
  };
}
