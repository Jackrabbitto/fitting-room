import { useRef, type PointerEvent } from 'react';

/*
 * A ruler you drag: the showroom's slider. Ticks are real units, the cursor sits on the value.
 * A range input underneath keeps it usable from a keyboard and readable by a screen reader.
 */

interface Mark {
  value: number;
  label: string;
}

interface Props {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  /** A numeral under every tick that is a multiple of this. */
  numberEvery: number;
  /** A tick at every multiple of this. Defaults to `step`. */
  tickEvery?: number;
  /** A line across the ruler at a value that matters, such as a limit. */
  mark?: Mark;
  unit?: string;
}

/** Percent of the ruler left clear at each end, so the end numerals are not cut off. */
const PAD = 5;

export function Ruler({
  label,
  min,
  max,
  step,
  value,
  onChange,
  numberEvery,
  tickEvery,
  mark,
  unit = 'mm',
}: Props) {
  const dragging = useRef(false);
  const percent = (v: number) =>
    PAD + ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (100 - 2 * PAD);
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const valueAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const share = (((e.clientX - box.left) / box.width) * 100 - PAD) / (100 - 2 * PAD);
    return snap(min + share * (max - min));
  };
  const every = tickEvery ?? step;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / every) * every; v <= max + 1e-9; v += every)
    ticks.push(Math.round(v * 1000) / 1000);

  return (
    <div
      className="ruler"
      data-testid={`ruler-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`}
      onPointerDown={(e) => {
        dragging.current = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* a browser without pointer capture still gets the first touch */
        }
        onChange(valueAt(e));
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        if (dragging.current) onChange(valueAt(e));
      }}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <svg aria-hidden="true">
        {ticks.map((v) => {
          const major = Math.abs(v / numberEvery - Math.round(v / numberEvery)) < 1e-6;
          return (
            <line
              key={v}
              x1={`${percent(v)}%`}
              x2={`${percent(v)}%`}
              y1="0"
              y2={major ? 13 : 7}
              className={major ? 'major' : undefined}
            />
          );
        })}
        {ticks
          .filter((v) => Math.abs(v / numberEvery - Math.round(v / numberEvery)) < 1e-6)
          .map((v) => (
            <text key={v} x={`${percent(v)}%`} y="31">
              {v}
            </text>
          ))}
        {mark && (
          <>
            <line
              className="limit"
              x1={`${percent(mark.value)}%`}
              x2={`${percent(mark.value)}%`}
              y1="0"
              y2="44"
            />
            <text className="limit" x={`${percent(mark.value)}%`} y="43" dx="5">
              {mark.label}
            </text>
          </>
        )}
      </svg>
      <div className="ruler-cursor" style={{ left: `${percent(value)}%` }} />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        aria-valuetext={`${value} ${unit}`}
        onChange={(e) => onChange(snap(Number(e.target.value)))}
      />
    </div>
  );
}
