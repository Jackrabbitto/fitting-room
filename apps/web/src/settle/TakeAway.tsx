import { useEffect, useRef, useState } from 'react';
import { Sheet } from '../ui/controls.tsx';

/* What was settled, to use away from the app: a picture to keep, and a message for a shop or a friend. */

export function TakeAway({
  open,
  picture,
  message,
  onClose,
}: {
  open: boolean;
  /** The picture's address in this page, once it has been drawn. */
  picture: string | null;
  message: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<'yes' | 'by hand' | null>(null);
  const words = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!copied) return;
    const leave = window.setTimeout(() => setCopied(null), 2600);
    return () => window.clearTimeout(leave);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied('yes');
    } catch {
      // not allowed here: the words are selected, for the rider to copy
      words.current?.focus();
      words.current?.select();
      setCopied('by hand');
    }
  };
  return (
    <Sheet title="Take it with you" open={open} onClose={onClose}>
      {open && (
        <>
          {picture && (
            <>
              <img
                className="keepsake"
                src={picture}
                alt="Your bike on both pairs of wheels, with their numbers"
              />
              <p>Press and hold the picture to save or send it.</p>
            </>
          )}
          <label className="message">
            <span>For the shop, or a friend</span>
            <textarea ref={words} readOnly rows={9} value={message} data-testid="message" />
          </label>
          <button type="button" className="main" onClick={() => void copy()}>
            {copied === 'yes' ? 'Copied' : copied ? 'Selected: copy it' : 'Copy the message'}
          </button>
        </>
      )}
    </Sheet>
  );
}
