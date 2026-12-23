import { useEffect, useRef, useState } from 'react';
import { Sheet } from '../ui/controls.tsx';
import { wasDeclined, wayToHand } from './hand.ts';
import { Send } from './icons.tsx';

/* What was tried on, to use away from the app: a picture to keep, and a message for a shop or a friend. */

/** The picture, and its address in this page. */
export interface Keepsake {
  file: File;
  url: string;
}

export function TakeAway({
  open,
  picture,
  message,
  onClose,
}: {
  open: boolean;
  /** The picture, once it has been drawn. */
  picture: Keepsake | null;
  message: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<'yes' | 'by hand' | null>(null);
  /** The picture that this browser turned out not to hand over. */
  const [refused, setRefused] = useState<Keepsake | null>(null);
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
  const way = open && picture && refused !== picture ? wayToHand(picture.file, picture.url) : null;
  const hand = async () => {
    try {
      await way?.hand();
    } catch (why) {
      if (!wasDeclined(why)) setRefused(picture);
    }
  };
  return (
    <Sheet title="Save or send" open={open} onClose={onClose}>
      {open && (
        <>
          {picture && (
            <>
              <img
                className="keepsake"
                src={picture.url}
                alt="Your bike on the wheels you tried, with their numbers, and as it was before"
              />
              {way ? (
                <button type="button" className="go" onClick={() => void hand()}>
                  <Send />
                  {way.sends ? 'Save or send the picture' : 'Save the picture'}
                </button>
              ) : (
                <p>Press and hold the picture to save or send it.</p>
              )}
            </>
          )}
          <label className="message">
            <b>Or ask a shop or a friend</b>
            <textarea ref={words} readOnly rows={8} value={message} data-testid="message" />
          </label>
          <button type="button" className="go quiet" onClick={() => void copy()}>
            {copied === 'yes' ? 'Copied' : copied ? 'Selected: copy it' : 'Copy the message'}
          </button>
        </>
      )}
    </Sheet>
  );
}
