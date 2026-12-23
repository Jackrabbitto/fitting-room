import { useEffect, useId, useRef, type ReactNode } from 'react';

/* Small controls shared by the tray's panels. */

/**
 * A row of choices that scrolls sideways when it is too long for its place. The pressed choice
 * is kept in sight without moving the page, and with `fade` the row is marked with which of its
 * ends have more to show, so the stylesheet can fade them.
 */
function useSidewaysRow<E extends HTMLElement>(value: unknown, count: number, fade: boolean) {
  const row = useRef<E>(null);
  useEffect(() => {
    const el = row.current;
    const chosen = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !chosen) return;
    const left = chosen.offsetLeft - el.offsetLeft;
    const pad = 28;
    if (left < el.scrollLeft + pad) el.scrollLeft = left - pad;
    else if (left + chosen.offsetWidth > el.scrollLeft + el.clientWidth - pad) {
      el.scrollLeft = left + chosen.offsetWidth - el.clientWidth + pad;
    }
  }, [value]);
  useEffect(() => {
    const el = row.current;
    if (!el || !fade) return;
    const mark = () => {
      const after = el.scrollWidth - el.clientWidth - el.scrollLeft > 2;
      const before = el.scrollLeft > 2;
      el.setAttribute('data-more', after && before ? 'both' : after ? 'after' : before ? 'before' : 'none');
    };
    mark();
    el.addEventListener('scroll', mark, { passive: true });
    const watch = new ResizeObserver(mark);
    watch.observe(el);
    return () => {
      el.removeEventListener('scroll', mark);
      watch.disconnect();
    };
  }, [count, fade]);
  return row;
}

/**
 * A row of choices, one of them taken.
 *
 * @param apart the first of those that are of another kind than the ones before it
 */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format = String,
  apart,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  format?: (value: T) => string;
  apart?: T;
}) {
  const row = useSidewaysRow<HTMLDivElement>(value, options.length, true);
  return (
    <div className="segmented" role="group" aria-label={label} ref={row}>
      {options.map((option) => (
        <button
          key={String(option)}
          type="button"
          aria-pressed={option === value}
          data-apart={option === apart || undefined}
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

/** A strip of named choices that scrolls sideways: a maker over a model, one of them taken. */
export function Strip<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: T; over: string; name: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const strip = useSidewaysRow<HTMLDivElement>(value, options.length, false);
  return (
    <div className="strip" role="group" aria-label={label} ref={strip}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="chip"
          aria-pressed={option.id === value}
          aria-label={`${option.over} ${option.name}`}
          onClick={() => onChange(option.id)}
        >
          <small>{option.over}</small>
          <span>{option.name}</span>
        </button>
      ))}
    </div>
  );
}

/** A sheet over the showroom, for reading: it takes the keyboard, and Escape or a tap outside closes it. */
export function Sheet({
  title,
  open,
  onClose,
  children,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={heading}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="sheet-inner">
        <header className="sheet-top">
          <h2 id={heading}>{title}</h2>
          <button type="button" className="pill small" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  );
}
