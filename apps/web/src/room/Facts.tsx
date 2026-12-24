import { useLayoutEffect, useRef } from 'react';
import { Chevron } from './icons.tsx';
import type { Figure, Said } from './words.ts';

/* The wheel in the middle of the row: its name, its three numbers, and what they mean for this bike. */

/** No smaller than this much of its size: a name that would have to be goes on to a second line. */
const LEAST = 0.76;

/**
 * A wheel's name, on the one line beside the button: in narrower letters where it is long, and in smaller
 * ones if that is not enough. The whole screen would move with every name that took a second line.
 */
function Name({ children }: { children: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = heading.current;
    if (!el) return;
    const fit = () => {
      el.dataset.set = 'wide';
      el.style.setProperty('--by', '1');
      if (el.scrollWidth <= el.clientWidth) return;
      el.dataset.set = 'narrow';
      const by = Math.min(1, el.clientWidth / el.scrollWidth);
      if (by < LEAST) el.dataset.set = 'two';
      else el.style.setProperty('--by', by.toFixed(3));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    void document.fonts.ready.then(fit);
    return () => watch.disconnect();
  }, [children]);
  return (
    <h2 ref={heading} data-testid="name">
      {children}
    </h2>
  );
}

export function Facts({
  name,
  figures,
  note: { text, news = '', flag },
  onNote,
  onAll,
}: {
  name: string;
  figures: readonly Figure[];
  note: Said;
  onNote: () => void;
  onAll: () => void;
}) {
  return (
    <div className="spec" data-testid="facts">
      <div className="spec-top">
        <Name>{name}</Name>
        <button type="button" className="more" onClick={onAll} data-testid="all">
          All wheels
          <Chevron />
        </button>
      </div>
      <dl data-testid="numbers">
        {figures.map(({ value, what }, i) => (
          <div key={i}>
            <dt>{what}</dt>
            <dd>{value ?? '–'}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className="note" data-flag={flag} onClick={onNote} data-testid="note">
        <span>
          {news && <b>{news}</b>}
          {text.slice(news.length)}
        </span>
        <Chevron />
      </button>
    </div>
  );
}
