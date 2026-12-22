import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { rulerTicks } from '../lib/ruler.ts';
import type { Depths } from '../lib/tape.ts';
import { TryOn } from '../tryon/engine.ts';

/*
 * The stage: the photo, lying like a print on the cutting mat, with a ruler in real millimetres
 * under it. The photo is the hero; everything else on the page answers to it.
 */

interface StageProps {
  depths: Depths;
  /** Called once the picture is on the canvas, with what was measured in it. Must not change between renders. */
  onReady: (tryOn: TryOn) => void;
  /** Show how long each redraw takes. For checking speed on a real phone. */
  showTimings: boolean;
}

/** An element's width in CSS pixels, kept up to date as the layout changes. */
function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return width;
}

export function Stage({ depths, onReady, showTimings }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const [tryOn, setTryOn] = useState<TryOn | null>(null);
  const [timing, setTiming] = useState({ last: 0, worst: 0 });
  const width = useWidth(scene);

  // Put the sample bike on the canvas once.
  useEffect(() => {
    if (!canvas.current) return;
    const t = TryOn.sample(canvas.current);
    setTryOn(t);
    onReady(t);
  }, [onReady]);

  // Redraw on the next frame whenever a depth changes. Several changes inside one frame cost one redraw.
  useEffect(() => {
    if (!tryOn) return;
    const frame = requestAnimationFrame(() => {
      if (tryOn.redraw(depths) && showTimings) {
        const last = tryOn.lastRedrawMs;
        setTiming((t) => ({ last, worst: Math.max(t.worst, last) }));
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [tryOn, depths, showTimings]);

  const ticks = tryOn ? rulerTicks(tryOn.wheels.rear, tryOn.wheels.front, tryOn.W, width) : [];

  return (
    <section className="stage" aria-label="Bike photo">
      <div className="bench">
        <div className="print">
          <div className="scene" ref={scene}>
            <canvas
              ref={canvas}
              data-testid="photo"
              role="img"
              aria-label={`Sample bike, side on. Rear rim shown ${Math.round(depths.rear)} millimetres deep, front rim ${Math.round(depths.front)}.`}
            />
            {showTimings && (
              <p className="timings" data-testid="timings">
                redraw {timing.last.toFixed(1)} ms · worst {timing.worst.toFixed(1)} ms
              </p>
            )}
          </div>
        </div>
        <svg className="ruler" aria-hidden="true" data-testid="ruler">
          {width > 0 && <line x1="0" x2={width} y1="0.5" y2="0.5" />}
          {ticks.map((t) => (
            <line key={t.x} x1={t.x} x2={t.x} y1="0" y2={t.length} />
          ))}
          {ticks.map(
            (t) =>
              t.label !== undefined && (
                <text key={t.x} x={t.x} y="25" textAnchor="middle">
                  {t.label}
                </text>
              ),
          )}
          {width > 0 && (
            <text x={width} y="25" textAnchor="end">
              mm
            </text>
          )}
        </svg>
      </div>
    </section>
  );
}
