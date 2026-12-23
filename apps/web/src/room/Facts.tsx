import type { ReactNode } from 'react';
import type { Wheelset } from '@fitting-room/catalogue';
import { Chevron } from './icons.tsx';
import { called, numbersOf } from './words.ts';

/* The wheel in the middle of the row: its name, its maker's three numbers, and what they mean for this bike. */

function Number({ value, what }: { value: string | null; what: string }) {
  return (
    <div>
      <dt>{what}</dt>
      <dd>{value ?? '–'}</dd>
    </div>
  );
}

export function Facts({
  set,
  count,
  note,
  flag = false,
  onNote,
  onAll,
}: {
  set: Wheelset;
  /** How many wheels there are in all. */
  count: number;
  note: ReactNode;
  flag?: boolean;
  onNote: () => void;
  onAll: () => void;
}) {
  const { depth, weight, tyres, suggested } = numbersOf(set);
  return (
    <div className="spec" data-testid="facts">
      <div className="spec-top">
        <h2 data-testid="name">{called(set)}</h2>
        <button type="button" className="chip-button" onClick={onAll} data-testid="all">
          All {count}
        </button>
      </div>
      <dl data-testid="numbers">
        <Number value={depth} what="rim depth" />
        <Number value={weight} what={weight ? 'the pair' : 'weight not given'} />
        <Number
          value={tyres}
          what={tyres ? (suggested ? 'tyres it suggests' : 'tyres') : 'tyres not given'}
        />
      </dl>
      <button type="button" className="note" data-flag={flag} onClick={onNote} data-testid="note">
        <span>{note}</span>
        <Chevron />
      </button>
    </div>
  );
}
