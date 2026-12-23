import { useId } from 'react';
import { tyreStandsMm } from '@fitting-room/core';

/*
 * What a photo from the side cannot show: how wide a tyre is. The tyre and its rim end-on, to
 * scale, between two lines as far apart as the widest tyre the frame's maker lists. What passes
 * the lines is pink.
 *
 * A diagram, drawn from widths in millimetres: the round shape of the tyre is this app's own.
 */

/** Half the width drawn, in millimetres: room for a 60 mm tyre and the lines beside it. */
const HALF = 36;
const TOP = -60;
const FOOT = 17;

export function TyreGauge({
  tyreMm,
  ownMm,
  rimMm,
  widestMm,
}: {
  tyreMm: number;
  /** The tyre on the bike now, where another is shown: its outline, for comparison. */
  ownMm?: number;
  /** The rim's outer width, where its maker gives it. */
  rimMm?: number;
  /** The widest tyre the frame is sold as taking, where that is known. */
  widestMm?: number;
}) {
  const id = useId();
  const tyre = (mm: number) => ({ cx: 0, cy: mm / 2 - tyreStandsMm(mm), r: mm / 2 });
  const rim = rimMm && (
    // walls to the rim's edge, drawing in towards the hub
    <path
      d={`M ${-rimMm / 2} 0 L ${-rimMm / 2} 5 Q ${-rimMm / 2} 12 ${-rimMm * 0.36} ${FOOT}
          L ${rimMm * 0.36} ${FOOT} Q ${rimMm / 2} 12 ${rimMm / 2} 5 L ${rimMm / 2} 0
          L ${rimMm / 2 - 3.2} 0 L ${rimMm / 2 - 3.2} 6 L ${3.2 - rimMm / 2} 6 L ${3.2 - rimMm / 2} 0 Z`}
    />
  );
  const lines = widestMm ? [-widestMm / 2, widestMm / 2] : null;
  const said =
    `The tyre end-on: ${Math.round(tyreMm)} millimetres wide` +
    (rimMm ? `, on a rim ${rimMm} wide` : '') +
    (widestMm ? `, between lines ${widestMm} apart.` : '.');
  return (
    <svg
      className="gauge"
      viewBox={`${-HALF} ${TOP} ${2 * HALF} ${FOOT - TOP}`}
      role="img"
      aria-label={said}
      data-testid="gauge"
    >
      <defs>
        <clipPath id={`${id}-out`}>
          {lines && (
            <>
              <rect x={-HALF} y={TOP} width={HALF + lines[0]} height={FOOT - TOP} />
              <rect x={lines[1]} y={TOP} width={HALF - lines[1]} height={FOOT - TOP} />
            </>
          )}
        </clipPath>
      </defs>
      <g className="gauge-tyre">
        <circle {...tyre(tyreMm)} />
        {rim}
      </g>
      {lines && (
        <g className="gauge-over" clipPath={`url(#${id}-out)`}>
          <circle {...tyre(tyreMm)} />
          {rim}
        </g>
      )}
      {ownMm !== undefined && <circle className="gauge-own" {...tyre(ownMm)} />}
      {lines?.map((x) => (
        <line key={x} className="gauge-line" x1={x} x2={x} y1={TOP + 3} y2={FOOT} />
      ))}
    </svg>
  );
}
