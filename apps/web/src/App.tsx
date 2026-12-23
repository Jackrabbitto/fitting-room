import { lazy, Suspense, useEffect, useState } from 'react';
import { TryOn } from './TryOn.tsx';
import { Room } from './room/Room.tsx';
import { useBike } from './tryon/useBike.ts';

/*
 * The app opens on a bike and wheels to try on it. Behind that is the bench, with every tyre and depth to
 * try as well, and the 3D showroom, which draws bikes the rider has not photographed and is only fetched
 * when asked for: it is most of the code.
 *
 * Which screen is shown is kept in the address after the #, so the page does not reload to
 * change screens and the choice survives where a page's address can carry nothing else.
 */

const Showroom = lazy(() => import('./Showroom.tsx').then((m) => ({ default: m.Showroom })));

type Screen = 'room' | 'bench' | 'showroom';

/** The screen the address asks for: `#bench`, `#showroom`, or `?showroom` with nothing after a #. */
function asked(): Screen {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === 'bench' || hash === 'showroom') return hash;
  return !hash && new URLSearchParams(window.location.search).has('showroom') ? 'showroom' : 'room';
}

/** The two screens that share the bike in the photo. */
function OnPhoto({ bench }: { bench: boolean }) {
  const on = useBike();
  // with no pictures of wheels there are none to put on, only depths and tyres to try
  const bare = on.loaded && !on.choices.length;
  return bench || bare ? <TryOn on={on} toRoom={!bare} /> : <Room on={on} />;
}

export function App() {
  const [screen, setScreen] = useState(asked);
  useEffect(() => {
    const follow = () => setScreen(asked());
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  if (screen !== 'showroom') return <OnPhoto bench={screen === 'bench'} />;
  return (
    <Suspense fallback={<div className="app" />}>
      <Showroom />
    </Suspense>
  );
}
