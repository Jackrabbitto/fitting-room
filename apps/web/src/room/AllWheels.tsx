import { useState } from 'react';
import type { WheelChoice } from '../tryon/pictures.ts';
import { Segmented, Sheet } from '../ui/controls.tsx';
import { depthOf, suits, type Riding } from './row.ts';
import { WheelImage } from './WheelImage.tsx';
import { called, numbersOf } from './words.ts';

/*
 * Every wheel there is a picture of, to look one up by its maker: to try it on, or to say that it is the
 * one on the bike now. By maker and then by depth, where the row goes by depth alone.
 */

const TRIED = 'Tried';
const KINDS: Record<string, Riding> = { Road: 'road', Gravel: 'gravel' };

export function AllWheels({
  title,
  open,
  choices,
  use,
  tried = [],
  picked,
  unsure,
  onPick,
  onClose,
}: {
  title: string;
  open: boolean;
  choices: readonly WheelChoice[];
  /** The riding to show first. */
  use: Riding;
  /** Those that have been on this bike before. */
  tried?: readonly string[];
  picked?: string;
  /** What the first card says, where it may be that none of these is the one. */
  unsure?: string;
  onPick: (id: string | undefined) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<string | null>(null);
  const makers = [...new Set(choices.map(({ set }) => set.maker))].sort((p, q) => p.localeCompare(q));
  const now = filter ?? (use === 'road' ? 'Road' : 'Gravel');
  const shown = choices
    .filter(({ set }) =>
      now === TRIED ? tried.includes(set.id) : now in KINDS ? suits(set, KINDS[now]) : set.maker === now,
    )
    .sort((p, q) => p.set.maker.localeCompare(q.set.maker) || depthOf(p.set) - depthOf(q.set));
  const close = () => {
    setFilter(null);
    onClose();
  };
  const pick = (id: string | undefined) => {
    setFilter(null);
    onPick(id);
  };
  return (
    <Sheet title={title} open={open} onClose={close}>
      {open && (
        <>
          <div className="finder">
            <Segmented
              label="Show"
              options={[...(tried.length > 1 ? [TRIED] : []), ...Object.keys(KINDS), ...makers]}
              apart={makers[0]}
              value={now}
              onChange={setFilter}
            />
          </div>
          <div className="tiles" role="group" aria-label="Wheels">
            {unsure && (
              <button type="button" className="tile" onClick={() => pick(undefined)}>
                <span className="tile-blank" aria-hidden="true">
                  ?
                </span>
                <b>{unsure}</b>
              </button>
            )}
            {shown.map(({ set, card }) => (
              <button
                key={set.id}
                type="button"
                className="tile"
                aria-pressed={set.id === picked}
                aria-label={called(set)}
                onClick={() => pick(set.id)}
              >
                <WheelImage src={card} lazy />
                <small>{set.maker}</small>
                <b>{set.name}</b>
                <small>{numbersOf(set).depth}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
