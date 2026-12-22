import { lazy, Suspense, useMemo } from 'react';
import { TryOn } from './TryOn.tsx';

/*
 * The app opens on the rider's own photo. The 3D showroom, which draws bikes the rider has not
 * photographed, is one tap away and is only fetched when asked for: it is most of the code.
 */

const Showroom = lazy(() => import('./Showroom.tsx').then((m) => ({ default: m.Showroom })));

export function App() {
  const showroom = useMemo(() => new URLSearchParams(window.location.search).has('showroom'), []);
  if (!showroom) return <TryOn />;
  return (
    <Suspense fallback={<div className="app" />}>
      <Showroom />
    </Suspense>
  );
}
