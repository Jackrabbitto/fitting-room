/*
 * The sample bike: a plain side-on road bike drawn to scale, so the app opens with something to
 * try. Every length below is in millimetres. It carries no maker's name, logo or likeness.
 *
 * drawSampleBike() returns where the wheels ended up, in pixels, in the same shape the ruler step
 * produces for a photo. The checks use that as ground truth for generated test photos.
 */

/** Width over height of the picture the sample is drawn for. */
export const ASPECT = 1.6;

const WHEELBASE = 990;
const R_TYRE = 339;
const R_RIM = 317;
const RIM_DEPTH = 45;
const HUB_ZONE = 0.4;
const PEARL = '#eceae2';
const PEARL_EDGE = '#b4b1a7';
const DARK = '#1c1d1f';
const DARK_2 = '#2a2c2e';
const STEEL = '#8f959b';
const FULL_TURN = 6.2832;

type Point = readonly [number, number];

/** Any 2D canvas context: a page's, a worker's, or a Node canvas library's. */
export type SampleContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface SampleOptions {
  /** `false` leaves whatever is already on the canvas behind the bike. Used by the checks. */
  backdrop?: boolean;
  /** Rim depths to draw, in millimetres. Default: 45 front and rear. Used by the checks. */
  rimDepthMm?: { rear: number; front: number };
}

/** One wheel of the drawing, in pixels. Matches the core's measured wheel, minus what only a photo has. */
export interface SampleWheel {
  cx: number;
  cy: number;
  sx: number;
  rt: number;
  ro: number;
  ri0: number;
  rf: number;
}

export interface SampleBike {
  rear: SampleWheel;
  front: SampleWheel;
  /** What the drawing was built from, to check measurements against. */
  truth: { wheelbaseMm: number; rearDepthMm: number; frontDepthMm: number; pxPerMm: number };
}

export function drawSampleBike(ctx: SampleContext, W: number, H: number, opts?: SampleOptions): SampleBike {
  const s = W / 1905; // pixels per millimetre
  const ox = W / 2 - (WHEELBASE / 2) * s; // rear axle, x
  const ground = H * 0.865;
  const oy = ground - R_TYRE * s; // axle height
  const depths = opts?.rimDepthMm ?? { rear: RIM_DEPTH, front: RIM_DEPTH };

  const X = (x: number) => ox + x * s;
  const Y = (y: number) => oy - y * s;

  function line(pts: readonly Point[], width: number, color: string) {
    ctx.beginPath();
    ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i][0]), Y(pts[i][1]));
    ctx.lineWidth = width * s;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function tube(pts: readonly Point[], width: number, color: string, edge?: string) {
    if (edge) line(pts, width + 3.5, edge);
    line(pts, width, color);
  }
  function disc(x: number, y: number, r: number, color: string) {
    ctx.beginPath();
    ctx.arc(X(x), Y(y), r * s, 0, FULL_TURN);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function ring(x: number, y: number, r: number, width: number, color: string) {
    ctx.beginPath();
    ctx.arc(X(x), Y(y), r * s, 0, FULL_TURN);
    ctx.lineWidth = width * s;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Studio wall and floor
  if (!opts || opts.backdrop !== false) {
    const wall = ctx.createLinearGradient(0, 0, 0, ground);
    wall.addColorStop(0, '#e2e4de');
    wall.addColorStop(1, '#ced2cb');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, ground);
    const floor = ctx.createLinearGradient(0, ground, 0, H);
    floor.addColorStop(0, '#b3b8b0');
    floor.addColorStop(1, '#a3a8a0');
    ctx.fillStyle = floor;
    ctx.fillRect(0, ground, W, H - ground);
    ctx.fillStyle = 'rgba(60,66,60,.35)';
    ctx.fillRect(0, ground - 1, W, 2);
  }

  // Soft shadows on the floor
  function shadow(x: number, spread: number, strength: number) {
    ctx.save();
    ctx.translate(X(x), ground + 5 * s);
    ctx.scale(1, 0.11);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, spread * s);
    g.addColorStop(0, 'rgba(20,24,20,' + strength + ')');
    g.addColorStop(1, 'rgba(20,24,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, spread * s, 0, FULL_TURN);
    ctx.fill();
    ctx.restore();
  }
  shadow(WHEELBASE / 2, 760, 0.22);
  shadow(0, 300, 0.38);
  shadow(WHEELBASE, 300, 0.38);

  // Far-side crank, behind everything
  tube(
    [
      [404, -70],
      [234, -70],
    ],
    26,
    '#2b2d2f',
  );
  ctx.fillStyle = '#232527';
  ctx.fillRect(X(196), Y(-58), 58 * s, 22 * s);

  function wheel(x: number, depth: number) {
    const cx = X(x);
    const cy = Y(0);
    // Tyre
    ctx.beginPath();
    ctx.arc(cx, cy, R_TYRE * s, 0, FULL_TURN);
    ctx.arc(cx, cy, R_RIM * s, 0, FULL_TURN, true);
    ctx.fillStyle = '#161719';
    ctx.fill();
    ring(x, 0, R_RIM + 11, 2.2, 'rgba(255,255,255,.055)');
    // Brake rotor, on the far side of the spokes
    ring(x, 0, 74, 10, 'rgba(150,156,162,.95)');
    ring(x, 0, 68, 1.2, 'rgba(90,96,102,.9)');
    disc(x, 0, 32, '#3a3d40');
    // Spokes
    ctx.lineWidth = 1.6 * s;
    ctx.strokeStyle = 'rgba(126,132,138,.85)';
    for (let i = 0; i < 24; i++) {
      const a = ((i * 15 + 4) * Math.PI) / 180;
      const b = a + (i % 2 ? 0.52 : -0.52);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(b) * 21 * s, cy + Math.sin(b) * 21 * s);
      ctx.lineTo(cx + Math.cos(a) * (R_RIM - depth + 1) * s, cy + Math.sin(a) * (R_RIM - depth + 1) * s);
      ctx.stroke();
    }
    // Rim
    const band = ctx.createRadialGradient(cx, cy, (R_RIM - depth) * s, cx, cy, R_RIM * s);
    band.addColorStop(0, '#202225');
    band.addColorStop(0.55, '#2a2d30');
    band.addColorStop(1, '#303336');
    ctx.beginPath();
    ctx.arc(cx, cy, R_RIM * s, 0, FULL_TURN);
    ctx.arc(cx, cy, (R_RIM - depth) * s, 0, FULL_TURN, true);
    ctx.fillStyle = band;
    ctx.fill();
    ring(x, 0, R_RIM - 0.9, 1.4, 'rgba(132,138,144,.6)');
    ring(x, 0, R_RIM - depth + 1.1, 1.8, 'rgba(176,184,192,.6)');
    // Decal blocks, no lettering. They sit mid-band and scale with the rim.
    ctx.lineCap = 'butt';
    ctx.lineWidth = (depth / 3) * s;
    ctx.strokeStyle = 'rgba(234,232,224,.92)';
    for (const start of [198, 18]) {
      for (let i = 0; i < 5; i++) {
        const a0 = ((start + i * 7.2) * Math.PI) / 180;
        ctx.beginPath();
        ctx.arc(cx, cy, (R_RIM - (depth * 23) / 45) * s, a0, a0 + (5.4 * Math.PI) / 180);
        ctx.stroke();
      }
    }
    ctx.lineCap = 'round';
    // Valve
    ctx.beginPath();
    ctx.moveTo(cx, cy + (R_RIM - depth + 2) * s);
    ctx.lineTo(cx, cy + (R_RIM - depth - 30) * s);
    ctx.lineWidth = 4.5 * s;
    ctx.strokeStyle = '#3a3c3f';
    ctx.stroke();
    // Hub
    disc(x, 0, 24, '#222426');
    disc(x, 0, 10, STEEL);
  }
  wheel(0, depths.rear);
  wheel(WHEELBASE, depths.front);

  // Cassette
  disc(0, 0, 58, '#878d93');
  ring(0, 0, 58, 1.5, '#5d6368');
  disc(0, 0, 45, '#9a9fa5');
  ring(0, 0, 45, 1.2, '#666c71');
  disc(0, 0, 31, '#a9aeb3');
  disc(0, 0, 12, '#55595d');

  // Frame
  const BB: Point = [404, -70];
  const ST: Point = [262, 409];
  const CROWN: Point = [839, 339];
  const HEAD: Point = [799, 473];
  tube(
    [
      [296, 294],
      [10, 8],
    ],
    15,
    PEARL,
    PEARL_EDGE,
  ); // seat stay
  tube([BB, [10, -8]], 21, PEARL, PEARL_EDGE); // chain stay
  tube([BB, ST], 36, PEARL, PEARL_EDGE); // seat tube
  tube([BB, [834, 356]], 46, PEARL, PEARL_EDGE); // down tube
  tube(
    [
      [268, 392],
      [804, 455],
    ],
    33,
    PEARL,
    PEARL_EDGE,
  ); // top tube
  tube([CROWN, HEAD], 50, PEARL, PEARL_EDGE); // head tube
  disc(BB[0], BB[1], 30, PEARL);
  // Fork
  ctx.beginPath();
  ctx.moveTo(X(822), Y(344));
  ctx.quadraticCurveTo(X(905), Y(165), X(981), Y(3));
  ctx.lineTo(X(999), Y(3));
  ctx.quadraticCurveTo(X(942), Y(172), X(858), Y(338));
  ctx.closePath();
  ctx.fillStyle = PEARL;
  ctx.fill();
  ctx.lineWidth = 1.8 * s;
  ctx.strokeStyle = PEARL_EDGE;
  ctx.stroke();
  disc(WHEELBASE, 0, 9, '#55595d');
  // Rear derailleur and chain
  line(
    [
      [404, 34],
      [2, 44],
    ],
    6,
    '#3d4043',
  );
  line(
    [
      [404, -174],
      [36, -152],
    ],
    6,
    '#3d4043',
  );
  tube(
    [
      [8, -26],
      [16, -74],
    ],
    16,
    DARK,
  );
  tube(
    [
      [16, -74],
      [34, -140],
    ],
    11,
    '#202224',
  );
  disc(16, -74, 13, DARK_2);
  disc(34, -140, 13, DARK_2);
  line(
    [
      [4, -44],
      [9, -64],
    ],
    6,
    '#3d4043',
  );

  // Crankset
  disc(BB[0], BB[1], 104, '#27292b');
  ring(BB[0], BB[1], 100, 2.2, 'rgba(150,156,162,.7)');
  ring(BB[0], BB[1], 72, 16, '#1d1e20');
  disc(BB[0], BB[1], 26, '#35383b');
  tube([BB, [576, -70]], 30, DARK);
  ctx.fillStyle = '#232527';
  ctx.fillRect(X(548), Y(-56), 66 * s, 24 * s);
  disc(BB[0], BB[1], 11, STEEL);

  // Seatpost and saddle
  tube([ST, [212, 578]], 27, DARK);
  line(
    [
      [150, 592],
      [272, 588],
    ],
    6,
    '#585c60',
  );
  ctx.beginPath();
  ctx.moveTo(X(78), Y(606));
  ctx.bezierCurveTo(X(90), Y(630), X(170), Y(626), X(250), Y(612));
  ctx.bezierCurveTo(X(300), Y(606), X(338), Y(606), X(352), Y(600));
  ctx.bezierCurveTo(X(330), Y(592), X(270), Y(594), X(200), Y(594));
  ctx.bezierCurveTo(X(140), Y(594), X(96), Y(596), X(78), Y(606));
  ctx.fillStyle = '#1a1b1d';
  ctx.fill();

  // Cockpit
  tube([HEAD, [785, 520]], 34, DARK_2);
  tube(
    [
      [788, 506],
      [886, 525],
    ],
    31,
    DARK,
  );
  ctx.beginPath();
  ctx.moveTo(X(886), Y(525));
  ctx.lineTo(X(938), Y(531));
  ctx.bezierCurveTo(X(992), Y(536), X(1012), Y(470), X(984), Y(420));
  ctx.bezierCurveTo(X(968), Y(392), X(930), Y(392), X(884), Y(396));
  ctx.lineWidth = 24 * s;
  ctx.strokeStyle = DARK;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(X(950), Y(530));
  ctx.lineTo(X(962), Y(578));
  ctx.lineTo(X(986), Y(594));
  ctx.lineTo(X(1004), Y(580));
  ctx.lineTo(X(996), Y(540));
  ctx.lineTo(X(978), Y(516));
  ctx.closePath();
  ctx.fillStyle = '#242628';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(X(996), Y(566));
  ctx.quadraticCurveTo(X(1010), Y(500), X(990), Y(440));
  ctx.lineWidth = 9 * s;
  ctx.strokeStyle = '#3d4043';
  ctx.stroke();

  ctx.restore();

  const cal = (x: number, depth: number): SampleWheel => ({
    cx: X(x),
    cy: Y(0),
    sx: 1,
    rt: R_TYRE * s,
    ro: R_RIM * s,
    ri0: (R_RIM - depth) * s,
    rf: R_RIM * s * HUB_ZONE,
  });
  return {
    rear: cal(0, depths.rear),
    front: cal(WHEELBASE, depths.front),
    truth: {
      wheelbaseMm: WHEELBASE,
      rearDepthMm: depths.rear,
      frontDepthMm: depths.front,
      pxPerMm: s,
    },
  };
}
