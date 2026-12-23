import { useEffect, useState } from 'react';

/** A short message that answers a tap, then leaves. */
export function useNotice(): { notice: string | null; say: (text: string) => void } {
  const [now, setNow] = useState<{ text: string; id: number } | null>(null);
  useEffect(() => {
    if (!now) return;
    const leave = window.setTimeout(() => setNow(null), 5200);
    return () => window.clearTimeout(leave);
  }, [now]);
  return {
    notice: now?.text ?? null,
    say: (text) => setNow((was) => ({ text, id: (was?.id ?? 0) + 1 })),
  };
}
