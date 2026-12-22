import { useRef, type PointerEvent } from 'react';
import {
  DEPTH_MAX,
  DEPTH_MIN,
  UCI_LIMIT,
  depthAtPercent,
  snapDepth,
  tapePercent,
} from '../lib/tape.ts';

/*
 * The tape measure: the one loud control. Drag anywhere along it to set a rim depth. A hidden
 * range input underneath keeps it usable from a keyboard and readable by a screen reader.
 */

const TICKS = Array.from({ length: DEPTH_MAX - DEPTH_MIN + 1 }, (_, i) => DEPTH_MIN + i);
const pct = (mm: number) => tapePercent(mm).toFixed(3) + '%';

interface TapeProps {
  /** The depth shown, in millimetres. */
  value: number;
  /** Called with a whole number of millimetres within the tape. */
  onChange: (mm: number) => void;
  label: string;
}

export function Tape({ value, onChange, label }: TapeProps) {
  const dragging = useRef(false);

  const depthAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return snapDepth(depthAtPercent(((e.clientX - box.left) / box.width) * 100));
  };

  return (
    <div
      className="tape"
      data-testid="tape"
      onPointerDown={(e) => {
        dragging.current = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* a browser without pointer capture still gets the first touch */
        }
        onChange(depthAt(e));
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        if (dragging.current) onChange(depthAt(e));
      }}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <svg aria-hidden="true">
        {TICKS.map((mm) => (
          <line key={mm} x1={pct(mm)} x2={pct(mm)} y1="0" y2={mm % 10 === 0 ? 21 : mm % 5 === 0 ? 14 : 8} />
        ))}
        {TICKS.filter((mm) => mm % 10 === 0).map((mm) => (
          <text key={mm} x={pct(mm)} y="46">
            {mm}
          </text>
        ))}
        <line className="uci" x1={pct(UCI_LIMIT)} x2={pct(UCI_LIMIT)} y1="0" y2="60" />
        <text className="uci" x={pct(UCI_LIMIT)} y="57" dx="4">
          UCI road limit
        </text>
      </svg>
      <div className="tape-cursor" style={{ left: pct(value) }} />
      <input
        type="range"
        min={DEPTH_MIN}
        max={DEPTH_MAX}
        step={1}
        value={Math.round(value)}
        aria-label={label}
        onChange={(e) => onChange(snapDepth(Number(e.target.value)))}
      />
    </div>
  );
}
