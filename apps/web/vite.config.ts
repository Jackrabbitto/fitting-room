import { existsSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The headers Netlify sends with every page, read from public/_headers, so that the local
 * preview (and the checks that drive it) are held to the same rules as the live site.
 */
function siteHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const text = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8');
  for (const line of text.split('\n')) {
    const match = /^\s+([A-Za-z-]+):\s*(.+)$/.exec(line);
    if (match) headers[match[1]] = match[2].trim();
  }
  return headers;
}

/**
 * Whether this build carries makers' photos. They are not in the repository, so most builds do
 * not, and such a build does not go looking for them.
 */
const hasPhotos = existsSync(new URL('./public/real/manifest.json', import.meta.url));

/** Whether this build carries riders' sample photos, lent for a private preview. Likewise not in the repository. */
const hasSamples = existsSync(new URL('./public/real/samples.json', import.meta.url));

export default defineConfig({
  plugins: [react()],
  define: { __HAS_PHOTOS__: JSON.stringify(hasPhotos), __HAS_SAMPLES__: JSON.stringify(hasSamples) },
  build: { target: 'es2022' },
  server: { port: 5173 },
  preview: { port: 4173, strictPort: true, headers: siteHeaders() },
});
