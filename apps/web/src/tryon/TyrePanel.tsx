import type { SideWall, Tread } from '@fitting-room/core';
import { Row, Segmented } from '../ui/controls.tsx';
import { TyreGauge } from './TyreGauge.tsx';
import { widthsFor, type OwnTyre, type TyreChoice, type TyreReport } from './tyres.ts';

/*
 * The Tyres tab: how wide, which side walls, which tread. Every choice is drawn on the photo. Beside
 * them stands what the photo cannot show, the tyre's width against the frame's, and what the makers
 * publish about it.
 */

const WALLS: Record<SideWall, string> = { own: 'Yours', black: 'Black', tan: 'Tan' };
const TREADS: Record<Tread, string> = { own: 'Yours', slick: 'Slick', knobs: 'Knobs' };

export function TyrePanel({
  own,
  drawn,
  choice,
  tread,
  pale,
  rimMm,
  widestMm,
  report,
  onChange,
  onName,
}: {
  own: OwnTyre;
  /** The width drawn, or null for the tyres in the photo as they are. */
  drawn: number | null;
  choice: TyreChoice;
  /** The tread drawn: the one picked, or the one that goes with the width. */
  tread: Tread;
  /** Whether the tyres in the photo have side walls of another colour than their tread. */
  pale: boolean;
  /** The rim's outer width, where its maker gives it. */
  rimMm?: number;
  /** The frame's widest tyre, where that is known. */
  widestMm?: number;
  report: TyreReport;
  onChange: (next: Partial<TyreChoice>) => void;
  /** Asks which bike it is. */
  onName: () => void;
}) {
  const said = report.shown !== undefined || report.frame !== undefined;
  return (
    <>
      <Row label="Width">
        <Segmented
          label="Tyre width in millimetres"
          options={widthsFor(own, drawn)}
          value={drawn ?? 'own'}
          onChange={(width) => onChange({ width })}
          format={(mm) => (mm === 'own' ? (own.given ? `Yours ${own.mm}` : 'Yours') : String(mm))}
        />
      </Row>
      <Row label="Walls">
        <Segmented
          label="Side walls"
          options={pale ? (['own', 'black'] as const) : (['own', 'tan'] as const)}
          value={choice.wall}
          onChange={(wall) => onChange({ wall })}
          format={(wall) => WALLS[wall]}
        />
      </Row>
      <Row label="Tread">
        <Segmented
          label="Tread"
          options={['own', 'slick', 'knobs'] as const}
          value={tread}
          onChange={(next) => onChange({ tread: next })}
          format={(next) => TREADS[next]}
        />
      </Row>
      <div className="tyre-facts">
        <TyreGauge
          tyreMm={drawn ?? own.mm}
          ownMm={drawn === null ? undefined : own.mm}
          rimMm={rimMm}
          widestMm={widestMm}
        />
        <div className="fine" data-testid="tyre-facts">
          {report.shown && <p className={report.shown.flag ? 'flagged' : undefined}>{report.shown.text}</p>}
          {report.frame && (
            <p className={report.frame.flag ? 'flagged' : undefined}>
              {report.frame.text}
              {report.frame.flag && ' Whether to run it is your call.'}
            </p>
          )}
          {report.ask && (
            <p>
              <button type="button" className="link" onClick={onName}>
                Name your bike
              </button>{' '}
              to see its widest tyre beside this one.
            </p>
          )}
          {!said && !report.ask && (
            <p>
              {own.given ? `Your ${own.mm} mm tyres` : `Your tyres, about ${Math.round(own.mm)} mm wide`}, as
              photographed.{' '}
              {own.onlyWider
                ? 'From this angle only wider ones can be drawn over them.'
                : 'Others are drawn from them, at true height.'}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
