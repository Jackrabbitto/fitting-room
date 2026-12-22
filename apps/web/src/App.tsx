import { lazy, Suspense, useEffect, useState } from 'react';
import { TryOn } from './TryOn.tsx';

/*
 * The app opens on the rider's own photo. The 3D showroom, which draws bikes the rider has not
 * photographed, is one tap away and is only fetched when asked for: it is most of the code.
 *
 * Which screen is shown is kept in the address after the #, so the page does not reload to
 * change screens and the choice survives where a page's address can carry nothing else.
 */

const Showroom = lazy(() => import('./Showroom.tsx').then((m) => ({ default: m.Showroom })));

/** Whether the address asks for the showroom: `#showroom`, or `?showroom` with nothing after a #. */
function asksForShowroom(): boolean {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash) return hash === 'showroom';
  return new URLSearchParams(window.location.search).has('showroom');
}

export function App() {
  const [showroom, setShowroom] = useState(asksForShowroom);
  useEffect(() => {
    const follow = () => setShowroom(asksForShowroom());
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  if (!showroom) return <TryOn />;
  return (
    <Suspense fallback={<div className="app" />}>
      <Showroom />
    </Suspense>
  );
}
