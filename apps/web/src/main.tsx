import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are served from this site. The page asks no other site for anything.
import '@fontsource/sofia-sans/latin-400.css';
import '@fontsource/sofia-sans/latin-600.css';
import '@fontsource/sofia-sans-extra-condensed/latin-700.css';
import './styles.css';
import { App } from './App.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root to mount on.');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
