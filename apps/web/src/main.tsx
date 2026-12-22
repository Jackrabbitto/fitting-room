import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are served from this site. The page asks no other site for anything.
import '@fontsource/departure-mono/latin-400.css';
import '@fontsource-variable/ibm-plex-sans/wght.css';
import './styles.css';
import { App } from './App.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root to mount on.');

// The rims carry their depth in the label typeface, drawn into a texture, so that face has to be
// in before the first wheel is built. A slow font is not waited for: a fallback is drawn instead.
const face = document.fonts.load('400 44px "Departure Mono"');
const patience = new Promise((done) => window.setTimeout(done, 1500));
void Promise.race([face, patience]).then(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
