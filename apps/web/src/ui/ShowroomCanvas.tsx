import { useEffect, useRef } from 'react';
import type { BikeSpec } from '../showroom/spec.ts';
import { Showroom, type Backdrop, type Insets, type ViewId } from '../showroom/stage.ts';

/* The 3D showroom as a React component: a full-size canvas kept in step with the spec, the view and the layout. */

interface Props {
  spec: BikeSpec;
  view: ViewId;
  /** Bumped to send the camera back to `view` even when `view` itself has not changed. */
  viewNonce: number;
  insets: Insets;
  backdrop: Backdrop;
  label: string;
  onFrame?: (ms: number) => void;
  onFail?: (reason: string) => void;
}

export function ShowroomCanvas({ spec, view, viewNonce, insets, backdrop, label, onFrame, onFail }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const showroom = useRef<Showroom | null>(null);
  const first = useRef({ spec, insets, onFail });

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let room: Showroom;
    try {
      room = new Showroom(el, first.current.spec);
    } catch (error) {
      first.current.onFail?.(error instanceof Error ? error.message : String(error));
      return;
    }
    room.setInsets(first.current.insets);
    showroom.current = room;
    const watch = new ResizeObserver(() => room.resize());
    watch.observe(el);
    return () => {
      watch.disconnect();
      room.dispose();
      showroom.current = null;
    };
  }, []);

  useEffect(() => {
    showroom.current?.setSpec(spec);
  }, [spec]);

  useEffect(() => {
    showroom.current?.setInsets(insets);
  }, [insets]);

  useEffect(() => {
    showroom.current?.setBackdrop(backdrop);
  }, [backdrop]);

  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    showroom.current?.lookFrom(view);
  }, [view, viewNonce]);

  useEffect(() => {
    if (showroom.current) showroom.current.onFrame = onFrame ?? null;
  }, [onFrame]);

  return <canvas ref={canvas} className="showroom" role="img" aria-label={label} data-testid="showroom" />;
}
