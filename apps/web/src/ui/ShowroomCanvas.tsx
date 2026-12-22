import { useEffect, useRef } from 'react';
import type { BikeSpec } from '../showroom/spec.ts';
import type { SkinPlace } from '../showroom/parts/relief.ts';
import { Showroom, type Backdrop, type Insets, type ViewId } from '../showroom/stage.ts';

/* The 3D showroom as a React component: a full-size canvas kept in step with the spec, the view and the layout. */

interface Props {
  spec: BikeSpec;
  view: ViewId;
  /** Bumped to send the camera back to `view` even when `view` itself has not changed. */
  viewNonce: number;
  insets: Insets;
  backdrop: Backdrop;
  /** The bike's maker's photo to wear as a skin: its address and where its wheels are. */
  skin?: { url: string; place: SkinPlace } | null;
  label: string;
  onFrame?: (ms: number) => void;
  onFail?: (reason: string) => void;
}

export function ShowroomCanvas({
  spec,
  view,
  viewNonce,
  insets,
  backdrop,
  skin,
  label,
  onFrame,
  onFail,
}: Props) {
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

  const skinUrl = skin?.url;
  const skinPlace = skin?.place;
  useEffect(() => {
    const room = showroom.current;
    if (!room) return;
    if (!skinUrl || !skinPlace) {
      room.setSkin(null);
      return;
    }
    let stale = false;
    const image = new Image();
    image.onload = () => {
      if (!stale) room.setSkin({ image, place: skinPlace });
    };
    image.src = skinUrl;
    return () => {
      stale = true;
    };
  }, [skinUrl, skinPlace]);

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
