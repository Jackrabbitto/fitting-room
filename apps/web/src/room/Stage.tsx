import { useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react';
import type { WorkingPhoto } from '../tryon/photo.ts';
import type { Arranged, BikeIn } from './arrange.ts';
import { isStill, moves } from './motion.ts';
import { paint, shadesOf } from './paint.ts';
import type { Ring } from './place.ts';
import { AS_PHOTOGRAPHED, type Fitting } from './workshop.ts';

/*
 * The bike in its photo: as it was photographed on one side of a line, and with the wheels that are picked
 * on the other. The line goes where a finger takes it, all the way over for either of the two buttons on
 * the photo's edge, and across when the bike itself is tapped.
 *
 * Both are painted once and lie over each other, so that moving the line paints nothing.
 */

/** How long the line takes to go across, and one pair of wheels to give way to the next. */
const SWEEP_MS = 560;
const FADE_MS = 220;
/** How long a photo takes to come into focus, and the bike in it to its place once its wheels are found. */
const FOCUS_MS = 380;
const GLIDE_MS = 620;
/** How far a finger goes before it is dragging the line and not tapping the bike. */
const DRAG_PX = 7;
/** Where the middle of a tyre's rubber is, seen from the side: this much of the way out to its edge. */
const ON_TYRE = 0.955;
/** This near to a side the line goes all the way. */
const TO_SIDE = 0.06;

/** Where the line is asked to go: how much of the bike is as before, from 0 to 1. A new one is obeyed once. */
export interface Sweep {
  to: number;
  n: number;
}

interface Props {
  photo: WorkingPhoto | null;
  /** A very small copy of it, shown out of focus until it is here. */
  soft?: string;
  /** Whether it is no photo of a place but a bike on white, which stands in the room itself. */
  studio?: boolean;
  /** The bike in its photo, which is known before the photo is here, and where on the screen that goes. */
  place: BikeIn;
  at: Arranged;
  /** How wide the screen is, and where what is written over the photo ends. */
  W: number;
  head: number;
  rings: readonly [Ring, Ring] | null;
  /** The wheels picked, once they are ready: until then the last ones stay on. */
  fitting: Fitting | null;
  /** Whether there are two states of the bike to tell apart. */
  compares: boolean;
  sweep: Sweep;
  /** Told where the line has come to stand, once a finger or a button has moved it. */
  onSettle: (share: number) => void;
  /**
   * What is being done to the photo or asked of the rider, and how far that has got: shown behind those
   * words, or round the bike's own wheels once they are found.
   */
  state: { text: string; share?: number; onWheels?: boolean } | null;
  /** Asks for places in the photo, and shows those pointed out so far. */
  onPoint?: (x: number, y: number) => void;
  points: readonly { x: number; y: number }[];
  label: string;
}

/** Readies a canvas for painting at the screen's own fineness. */
function clean(canvas: HTMLCanvasElement, W: number, H: number): CanvasRenderingContext2D | null {
  const fine = Math.min(window.devicePixelRatio || 1, 3);
  const [w, h] = [Math.round(W * fine), Math.round(H * fine)];
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const c = canvas.getContext('2d');
  c?.setTransform(fine, 0, 0, fine, 0, 0);
  c?.clearRect(0, 0, W, H);
  return c;
}

/** A ring in the photo as a line on the screen, from its top round as the hands of a clock go. */
function outlineOf({ cx, cy, r, q, phi }: Ring, { k, x, y }: Arranged): string {
  const [rx, ry] = [ON_TYRE * r * q * k, ON_TYRE * r * k];
  const up = 1 / Math.hypot(Math.sin(phi) / rx, Math.cos(phi) / ry);
  const [mx, my] = [x + k * cx, y + k * cy];
  const round = `A ${rx} ${ry} ${(phi * 180) / Math.PI} 0 1`;
  return `M ${mx} ${my - up} ${round} ${mx} ${my + up} ${round} ${mx} ${my - up}`;
}

/** Has a new photo come into focus, on either side of the line. */
function focus(canvas: HTMLCanvasElement | null) {
  if (isStill()) return;
  moves(FOCUS_MS);
  canvas?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FOCUS_MS, easing: 'ease-out' });
}

/** Keeps the bike as it was photographed painted. Once its wheels are found it glides to its place. */
function useBefore(
  canvas: RefObject<HTMLCanvasElement | null>,
  source: HTMLCanvasElement | null,
  { at, W }: { at: Arranged; W: number },
  found: boolean,
) {
  const was = useRef<{ source: unknown; found: boolean; W: number; at: Arranged } | null>(null);
  useLayoutEffect(() => {
    if (!source) return;
    const put = (now: Arranged) => {
      const c = canvas.current && clean(canvas.current, W, at.edge);
      if (c) paint(c, { photo: source, at: now, on: AS_PHOTOGRAPHED });
    };
    const last = was.current;
    was.current = { source, found, W, at };
    if (last?.source !== source || last.found || !found || last.W !== W || isStill()) {
      put(at);
      return;
    }
    moves(GLIDE_MS);
    let frame = 0;
    let begun = 0;
    const step = (time: number) => {
      begun ||= time;
      const t = Math.min(1, (time - begun) / GLIDE_MS);
      const done = 1 - (1 - t) ** 3;
      const mix = (key: 'k' | 'x' | 'y') => last.at[key] + (at[key] - last.at[key]) * done;
      put({ ...at, k: mix('k'), x: mix('x'), y: mix('y') });
      if (t < 1) frame = requestAnimationFrame(step);
    };
    put({ ...at, k: last.at.k, x: last.at.x, y: last.at.y });
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [canvas, source, at, found, W]);
  useLayoutEffect(() => {
    if (source) focus(canvas.current);
  }, [canvas, source]);
}

/** Keeps the bike with its new wheels painted, the next pair coming on over the last. */
function useAfter(
  canvases: readonly RefObject<HTMLCanvasElement | null>[],
  source: HTMLCanvasElement | null,
  scene: { at: Arranged; W: number },
  fitting: Fitting | null,
) {
  const now = useRef<{ top: number; on: Fitting; source: unknown; scene: unknown; fade?: Animation }>({
    top: 0,
    on: AS_PHOTOGRAPHED,
    source: null,
    scene: null,
  });
  useLayoutEffect(() => {
    if (!source) return;
    const was = now.current;
    const on = fitting ?? (was.source === source ? was.on : AS_PHOTOGRAPHED);
    const fades = was.source === source && was.scene === scene && was.on !== on && !isStill();
    if (was.source === source && was.scene === scene && was.on === on) return;
    was.fade?.finish();
    const top = fades ? 1 - was.top : was.top;
    const [over, under] = [canvases[top].current, canvases[1 - top].current];
    const c = over && clean(over, scene.W, scene.at.edge);
    if (!over || !under || !c) return;
    paint(c, { photo: source, at: scene.at, on });
    over.style.visibility = 'visible';
    over.style.zIndex = '1';
    under.style.zIndex = '0';
    let fade: Animation | undefined;
    if (fades) {
      moves(FADE_MS);
      fade = over.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' });
      fade.onfinish = () => {
        under.style.visibility = 'hidden';
      };
    } else under.style.visibility = 'hidden';
    if (was.source !== source) focus(over);
    now.current = { top, on, source, scene, fade };
  }, [canvases, source, scene, fitting]);
}

/** What is round a photo that does not fill its place: the photo again, far out of focus. */
function Around({ source }: { source: HTMLCanvasElement }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = canvas.current?.getContext('2d');
    c?.drawImage(source, 0, 0, c.canvas.width, c.canvas.height);
  }, [source]);
  return <canvas ref={canvas} width={36} height={Math.round((36 * source.height) / source.width)} />;
}

/** The floor under a bike that stands in the room itself, on one side of the line or the other. */
function Floor({
  place,
  at,
  on,
  side,
}: {
  place: BikeIn;
  at: Arranged;
  on: Fitting;
  side: 'before' | 'after';
}) {
  return (
    <div className={`stage-floor ${side}`}>
      {shadesOf(place, at, on).map(({ x, y, rx, ry, dark }, i) => (
        <i key={i} className={dark} style={{ left: x - rx, top: y - ry, width: 2 * rx, height: 2 * ry }} />
      ))}
    </div>
  );
}

export function Stage(props: Props) {
  const { photo, soft, studio, place, at, W, head, rings, fitting, compares, sweep, onSettle } = props;
  const { state, onPoint, points, label } = props;
  const before = useRef<HTMLCanvasElement>(null);
  const one = useRef<HTMLCanvasElement>(null);
  const other = useRef<HTMLCanvasElement>(null);
  const afters = useMemo(() => [one, other], []);
  const inPhoto = useId();
  const source = useMemo(() => {
    if (!photo) return null;
    const canvas = document.createElement('canvas');
    canvas.width = photo.W;
    canvas.height = photo.H;
    canvas.getContext('2d')?.putImageData(photo.pixels, 0, 0);
    return canvas;
  }, [photo]);
  const scene = useMemo(() => ({ at, W }), [at, W]);

  useBefore(before, source, scene, rings !== null);
  useAfter(afters, source, scene, fitting);

  /** The wheels on the bike: while the next are made ready, the last ones stay. */
  const [worn, setWorn] = useState(AS_PHOTOGRAPHED);
  if (fitting && fitting !== worn) setWorn(fitting);

  // --- the line ---

  const [share, setShare] = useState(sweep.to);
  const [obeyed, setObeyed] = useState(sweep);
  if (obeyed !== sweep) {
    setObeyed(sweep);
    setShare(sweep.to);
  }
  useLayoutEffect(() => moves(SWEEP_MS), [sweep]);
  const [held, setHeld] = useState(false);
  const press = useRef<{ x: number; y: number; drags: boolean } | null>(null);
  const go = (to: number) => {
    moves(SWEEP_MS);
    setShare(to);
    onSettle(to);
  };

  const shareAt = (e: PointerEvent) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - left) / width));
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, y: e.clientY, drags: false };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || !compares) return;
    if (!p.drags && Math.abs(e.clientX - p.x) < DRAG_PX) return;
    p.drags = true;
    setHeld(true);
    moves(120);
    setShare(shareAt(e));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    press.current = null;
    setHeld(false);
    if (!p) return;
    if (p.drags) {
      const to = shareAt(e);
      go(to < TO_SIDE || to > 1 - TO_SIDE ? Math.round(to) : to);
      return;
    }
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_PX) return;
    if (onPoint) {
      const { left, top } = e.currentTarget.getBoundingClientRect();
      onPoint((e.clientX - left - at.x) / at.k, (e.clientY - top + at.from - at.y) / at.k);
    } else if (compares) go(share > 0 && share < 1 ? 0 : 1 - share);
  };
  const letGo = () => {
    press.current = null;
    setHeld(false);
  };

  const seen = compares ? share : 1;
  const from = Math.max(at.from, head);
  return (
    <div
      className="stage"
      data-testid="stage"
      data-share={seen}
      data-held={held}
      data-line={compares && seen > 0 && seen < 1}
      style={{ height: at.edge, ['--line' as string]: `${seen * W}px` }}
    >
      <div className="stage-wall">
        {source && !studio && (at.from > 0 || at.left > 0) && <Around source={source} />}
        {studio && (
          <>
            <Floor place={place} at={at} on={AS_PHOTOGRAPHED} side="before" />
            <Floor place={place} at={at} on={worn} side="after" />
          </>
        )}
      </div>
      {soft && !compares && (
        <div
          className="stage-soft"
          data-gone={studio === true && source !== null}
          style={{ top: at.from, left: at.left, width: at.right - at.left, height: at.edge - at.from }}
        >
          <img
            src={soft}
            alt=""
            style={{
              left: at.x - at.left,
              top: at.y - at.from,
              width: at.k * place.W,
              height: at.k * place.H,
            }}
          />
        </div>
      )}
      {/* what is painted there is the last photo's, until the next one comes */}
      <div className="stage-before" hidden={!source}>
        <canvas ref={before} role="img" aria-label={label} data-testid="photo" />
      </div>
      <div className="stage-after" aria-hidden="true" hidden={!source}>
        <canvas ref={one} />
        <canvas ref={other} />
      </div>
      <div
        className="stage-touch"
        data-testid="touch"
        style={{ top: at.from, bottom: 0 }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={letGo}
      />
      {points.map(({ x, y }, i) => (
        <i key={i} className="stage-point" style={{ left: at.x + at.k * x, top: at.y + at.k * y }} />
      ))}
      {state?.onWheels && rings && (
        <svg className="stage-rings" width={W} height={at.edge} aria-hidden="true">
          <clipPath id={inPhoto}>
            <rect x={at.left} y={at.from} width={at.right - at.left} height={at.edge - at.from} />
          </clipPath>
          {rings.map((ring, i) => (
            <g key={i} clipPath={`url(#${inPhoto})`}>
              <path d={outlineOf(ring, at)} />
              <path
                d={outlineOf(ring, at)}
                pathLength={1}
                style={{ strokeDashoffset: 1 - (state.share ?? 0) }}
              />
            </g>
          ))}
        </svg>
      )}
      {state && (
        <p className="stage-state" role="status" style={{ top: at.edge }} data-testid="state">
          {state.share !== undefined && !state.onWheels && (
            <i style={{ transform: `scaleX(${state.share})` }} />
          )}
          {state.text}
        </p>
      )}
      {compares && !state && (
        <>
          <i className="stage-line" style={{ top: from, height: at.edge - from }}>
            <b />
          </i>
          <div className="flip" role="group" aria-label="The bike’s wheels" style={{ top: at.edge }}>
            <button type="button" aria-pressed={seen === 1} onClick={() => go(1)}>
              Before
            </button>
            <button type="button" aria-pressed={seen === 0} onClick={() => go(0)}>
              After
            </button>
          </div>
        </>
      )}
    </div>
  );
}
