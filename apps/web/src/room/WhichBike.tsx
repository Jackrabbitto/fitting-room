import { BIKES } from '@fitting-room/catalogue';
import type { TheBike } from '../tryon/useBike.ts';
import { Segmented, Sheet } from '../ui/controls.tsx';

/* Which bike it is and which tyres are on it: what a photo cannot say, and what the makers' limits hang on. */

const ANOTHER = 'Another bike';
const called = (id: string) => {
  const bike = BIKES.find((one) => one.id === id);
  return bike ? `${bike.maker} ${bike.name}` : ANOTHER;
};
const TYRES = [0, 25, 28, 30, 32, 35, 38, 40, 45, 50, 55] as const;
/** The widest tyre a frame that is not listed might be sold as taking. */
const WIDEST = [0, 28, 30, 32, 34, 35, 38, 40, 45, 50, 55] as const;
const width = (mm: number) => (mm ? `${mm} mm` : 'Not sure');

export function WhichBike({ on, open, onClose }: { on: TheBike; open: boolean; onClose: () => void }) {
  const { bike, size, known } = on;
  return (
    <Sheet title="Which bike is it?" open={open} onClose={onClose}>
      {open && (
        <>
          <p>So that the numbers are for your frame.</p>
          <div className="chips" role="group" aria-label="Bike">
            {[...BIKES.map(({ id }) => id), ANOTHER].map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === (bike?.id ?? ANOTHER)}
                onClick={() => on.nameBike(id)}
              >
                {called(id)}
              </button>
            ))}
          </div>
          {bike ? (
            <>
              <h3>Its size</h3>
              <Segmented
                label="Frame size"
                options={bike.sizes.map(({ id }) => id)}
                value={size?.id ?? bike.sizes[0].id}
                onChange={(id) => on.tell({ size: id })}
              />
            </>
          ) : (
            <>
              <h3>The widest tyre its maker lists</h3>
              <Segmented
                label="The widest tyre its maker lists"
                options={WIDEST}
                value={(known.widestMm ?? 0) as (typeof WIDEST)[number]}
                onChange={(mm) => on.tell({ widestMm: mm })}
                format={width}
              />
            </>
          )}
          <h3>Tyres on it now</h3>
          <Segmented
            label="Tyres on it now"
            options={TYRES}
            value={(known.tyreMm ?? 0) as (typeof TYRES)[number]}
            onChange={(mm) => on.tell({ tyreMm: mm })}
            format={width}
          />
          <button type="button" className="go" onClick={onClose}>
            Done
          </button>
        </>
      )}
    </Sheet>
  );
}
