import { useLayoutEffect, useState, type RefObject } from 'react';

/** How large a part of the page is, before it is first drawn and whenever that changes. */
export function useBox(of: RefObject<HTMLElement | null>): { w: number; h: number } {
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = of.current;
    if (!el) return;
    const measure = () => {
      const { width: w, height: h } = el.getBoundingClientRect();
      setBox((was) => (was.w === w && was.h === h ? was : { w, h }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [of]);
  return box;
}
