import type { ReactNode } from 'react';

/* Small controls shared by the tray's panels. */

/** A row of choices, one of them taken. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format = String,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  format?: (value: T) => string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option)}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
        >
          {format(option)}
        </button>
      ))}
    </div>
  );
}

/** A row of colours, one of them taken. */
export function Swatches<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, { label: string; swatch: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="swatches" role="group" aria-label={label}>
      {(Object.keys(options) as T[]).map((id) => (
        <button
          key={id}
          type="button"
          className="swatch"
          aria-pressed={id === value}
          aria-label={options[id].label}
          title={options[id].label}
          onClick={() => onChange(id)}
        >
          <span style={{ background: options[id].swatch }} data-finish={id} />
        </button>
      ))}
    </div>
  );
}

/** A measurement: small label, tall numerals, unit. */
export function Readout({
  label,
  value,
  unit,
  note,
  pressed,
  onPress,
  testId,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  note?: ReactNode;
  pressed?: boolean;
  onPress?: () => void;
  testId?: string;
}) {
  const body = (
    <>
      <span className="readout-label">{label}</span>
      <span className="readout-value">
        <b data-testid={testId}>{value}</b>
        {unit && <i>{unit}</i>}
      </span>
      {note !== undefined && <span className="readout-note">{note}</span>}
    </>
  );
  return onPress ? (
    <button className="readout" type="button" aria-pressed={pressed} onClick={onPress}>
      {body}
    </button>
  ) : (
    <div className="readout">{body}</div>
  );
}

/** A label with its control, on one line. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="row">
      <span className="row-label">{label}</span>
      {children}
    </div>
  );
}
