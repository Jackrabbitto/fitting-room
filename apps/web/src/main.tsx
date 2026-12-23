import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are served from this site. The page asks no other site for anything.
import '@fontsource/departure-mono/latin-400.css';
import '@fontsource-variable/ibm-plex-sans/wght.css';
import '@fontsource-variable/mona-sans/wdth.css';
import './styles.css';
import { App } from './App.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root to mount on.');

// The first screen is laid out round its words, so their typeface has to be in before it is shown; and the
// showroom's rims carry their depth in the label typeface, drawn into a texture. A slow font is not waited
// for: a fallback is drawn instead.
const faces = Promise.all([
  document.fonts.load('500 32px "Mona Sans Variable"'),
  document.fonts.load('400 44px "Departure Mono"'),
]);
const patience = new Promise((done) => window.setTimeout(done, 1500));
void Promise.race([faces, patience]).then(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
