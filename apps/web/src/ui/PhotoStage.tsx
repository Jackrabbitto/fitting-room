import { useEffect, useRef, useState } from 'react';
import { photoUrl, type BikePhoto, type WheelsetPhotos } from '../photo/manifest.ts';
import { fit, wheelTransform } from '../photo/place.ts';
import type { WheelName } from '../showroom/spec.ts';
import type { Backdrop, Insets } from '../showroom/stage.ts';

/*
 * The photo view: a maker's own photo of a bike, with another maker's wheels put in at true
 * scale. Back to front: the wheels, then the bike's frame, drivetrain and tyres, which were cut
 * from the photo so that the wheels show behind them.
 */

const pictures = new Map<string, Promise<HTMLImageElement>>();
function picture(name: string): Promise<HTMLImageElement> {
  let wait = pictures.get(name);
  if (!wait) {
    wait = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`could not load ${name}`));
      img.src = photoUrl(name);
    });
    pictures.set(name, wait);
  }
  return wait;
}

interface Props {
  bike: BikePhoto;
  /** The wheels to put in, or none: the wheels the bike was shot with. */
  wheels: WheelsetPhotos | null;
  /** The makers' published rim depths for those wheels, in millimetres. */
  depthMm: Record<WheelName, number> | null;
  insets: Insets;
  backdrop: Backdrop;
  label: string;
}

const SIDES: readonly WheelName[] = ['rear', 'front'];

export function PhotoStage({ bike, wheels, depthMm, insets, backdrop, label }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !size.w || !size.h) return;
    let stale = false;
    const names = [bike.image, ...(wheels ? SIDES.map((s) => wheels[s].image) : [bike.stock])];
    Promise.all(names.map(picture))
      .then(([frame, ...rest]) => {
        if (stale) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        el.width = Math.round(size.w * dpr);
        el.height = Math.round(size.h * dpr);
        const c = el.getContext('2d')!;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, size.w, size.h);
        const free = {
          left: insets.left,
          top: insets.top,
          width: size.w - insets.left - insets.right,
          height: size.h - insets.top - insets.bottom,
        };
        const at = fit(bike.width, bike.height, free, backdrop === 'showroom' ? 20 : 10);
        if (backdrop === 'showroom') {
          // a studio photo is lit for a light wall: in the dark showroom it hangs as a print
          const pad = 8;
          c.fillStyle = '#f1f0ec';
          c.beginPath();
          c.roundRect(
            at.x - pad,
            at.y - pad,
            bike.width * at.scale + 2 * pad,
            bike.height * at.scale + 2 * pad,
            4,
          );
          c.fill();
        }
        c.imageSmoothingQuality = 'high';
        c.translate(at.x, at.y);
        c.scale(at.scale, at.scale);
        if (wheels) {
          SIDES.forEach((side, i) => {
            c.save();
            c.transform(...wheelTransform(bike.wheels[side], wheels[side], bike.squash, depthMm?.[side]));
            c.drawImage(rest[i], 0, 0);
            c.restore();
          });
        } else {
          c.drawImage(rest[0], 0, 0);
        }
        c.drawImage(frame, 0, 0);
        el.dataset.drawn = `${bike.image}|${wheels ? wheels.rear.image : 'stock'}`;
        setFailed(false);
      })
      .catch(() => {
        if (!stale) setFailed(true);
      });
    return () => {
      stale = true;
    };
  }, [bike, wheels, depthMm, insets, backdrop, size]);

  return (
    <>
      <canvas ref={canvas} className="photo-stage" role="img" aria-label={label} data-testid="photo" />
      {failed && (
        <p className="failed" role="alert">
          The photo could not be loaded.
        </p>
      )}
    </>
  );
}
