import { useState } from 'react';
import { YOURS } from '../tryon/own.ts';
import type { WheelChoice } from '../tryon/pictures.ts';
import { Segmented, Sheet } from '../ui/controls.tsx';

/*
 * Every wheel there is a picture of, to pick from: the two a rider wants to set against each other, or
 * the one that is on their bike now.
 */

const EVERY_ONE = 'All';

export function WheelPicker({
  title,
  open,
  choices,
  first,
  many,
  use,
  onDone,
  onClose,
}: {
  title: string;
  open: boolean;
  choices: readonly WheelChoice[];
  /** What the first card says, which stands for the rider's own wheels. */
  first: string;
  /** How many to pick. */
  many: 1 | 2;
  /** The riding to show first. */
  use: 'road' | 'gravel';
  onDone: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const kinds = { Road: 'road', Gravel: 'gravel' } as const;
  const both = new Set(choices.map(({ set }) => set.use)).size > 1;
  const now = filter ?? (both ? (use === 'road' ? 'Road' : 'Gravel') : EVERY_ONE);
  const shown = choices.filter(
    ({ set }) =>
      now === EVERY_ONE ||
      now === set.maker ||
      (now in kinds && [kinds[now as keyof typeof kinds], 'both'].includes(set.use)),
  );

  const pick = (id: string) => {
    if (many === 1) {
      onDone([id]);
      return;
    }
    // a third takes the place of the first
    setPicked((was) => (was.includes(id) ? was.filter((one) => one !== id) : [...was, id].slice(-many)));
  };
  const card = (id: string) => ({
    type: 'button' as const,
    className: 'wheel-card',
    'aria-pressed': picked.includes(id),
    onClick: () => pick(id),
  });

  return (
    <Sheet title={title} open={open} onClose={onClose}>
      {open && (
        <>
          <div className="picker-top">
            <Segmented
              label="Kind of wheel"
              options={[
                EVERY_ONE,
                ...(both ? Object.keys(kinds) : []),
                ...new Set(choices.map((c) => c.set.maker)),
              ]}
              value={now}
              onChange={setFilter}
            />
          </div>
          <div className="picker" role="group" aria-label="Wheels">
            <button {...card(YOURS)}>
              <span className="wheel-pic own" aria-hidden="true">
                {many === 1 ? '?' : 'Yours'}
              </span>
              <span>{first}</span>
            </button>
            {shown.map(({ set, card: picture }) => (
              <button key={set.id} {...card(set.id)} aria-label={`${set.maker} ${set.name}`}>
                <img className="wheel-pic" src={picture} alt="" loading="lazy" decoding="async" />
                <small>{set.maker}</small>
                <span>{set.name}</span>
              </button>
            ))}
          </div>
          {many === 2 && (
            <div className="picker-foot">
              <button
                type="button"
                className="main"
                disabled={picked.length < 2}
                onClick={() => {
                  setPicked([]);
                  onDone(picked);
                }}
              >
                {picked.length < 2 ? `Pick ${picked.length ? 'one more' : 'two'}` : 'Compare these two'}
              </button>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
