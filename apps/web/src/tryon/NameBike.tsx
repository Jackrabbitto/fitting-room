import { BIKES } from '@fitting-room/catalogue';
import { Row, Segmented, Sheet, Strip } from '../ui/controls.tsx';
import type { TheBike } from './useBike.ts';

/* Which bike it is and which tyres are on it, from the rider: what steadies the scale, and what a photo cannot say. */

const NOT_NAMED = 'not-named';
const BIKE_CHOICES = [
  { id: NOT_NAMED, over: 'Bike', name: 'Not named' },
  ...BIKES.map((b) => ({ id: b.id, over: b.maker, name: b.name })),
];
const TYRES = [0, 25, 28, 30, 32, 35, 38, 40, 45, 50, 55] as const;
/** The widest tyre a frame that is not listed might be sold as taking. */
const WIDEST = [0, 28, 30, 32, 34, 35, 38, 40, 45, 50, 55] as const;

export function NameBike({ on, open, onClose }: { on: TheBike; open: boolean; onClose: () => void }) {
  const { bike, size, measure, known } = on;
  return (
    <Sheet title="Name your bike" open={open} onClose={onClose}>
      <p>
        Optional. Its maker’s wheelbase steadies the scale, and its widest tyre is set beside the wheels you
        try. Your tyre size says which wheels need another.
      </p>
      <Strip label="Bike" options={BIKE_CHOICES} value={bike?.id ?? NOT_NAMED} onChange={on.nameBike} />
      {bike && (
        <Row label="Size">
          <Segmented
            label="Frame size"
            options={bike.sizes.map((s) => s.id)}
            value={size?.id ?? bike.sizes[0].id}
            onChange={(id) => on.tell({ size: id })}
          />
        </Row>
      )}
      <Row label="Tyre">
        <Segmented
          label="Tyre width"
          options={TYRES}
          value={(known.tyreMm ?? 0) as (typeof TYRES)[number]}
          onChange={(mm) => on.tell({ tyreMm: mm })}
          format={(mm) => (mm ? `${mm} mm` : 'Not sure')}
        />
      </Row>
      {!bike && (
        <Row label="Widest">
          <Segmented
            label="Widest tyre the frame is sold as taking"
            options={WIDEST}
            value={(known.widestMm ?? 0) as (typeof WIDEST)[number]}
            onChange={(mm) => on.tell({ widestMm: mm })}
            format={(mm) => (mm ? `${mm} mm` : 'Not sure')}
          />
        </Row>
      )}
      <p data-testid="bike-note">
        {measure?.angled
          ? 'From this angle a photo cannot say how far apart the hubs are, so your bike’s wheelbase is not used.'
          : bike && size && measure
            ? `${bike.maker} publishes ${size.wheelbaseMm.value} mm between the hubs of a size ${size.id}. Your photo reads ${Math.round(measure.wheelbaseMm)} mm.`
            : measure
              ? `Your photo reads ${Math.round(measure.wheelbaseMm)} mm between the hubs.`
              : 'The photo has not been read yet.'}
        {bike
          ? ` ${bike.maker} lists ${bike.tyreMaxMm.value} mm as its widest tyre.`
          : ' If your bike is not listed, give the widest tyre its maker lists for the frame.'}
      </p>
    </Sheet>
  );
}
