import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the React app runs on 5173 and proxies API calls to the
// Express server on 4000. In production the Express server hosts the
// built app, so relative /api paths just work.
//
// GitHub Pages serves the site from a subpath
// (https://monitacodes.github.io/large-print-word-search-generator/),
// so the Pages workflow builds with
// VITE_BASE=/large-print-word-search-generator/. Local builds keep '/'.
//
// Set VITE_API_URL at build time to point the frontend at a hosted
// Express API. Without it, the app tries a same-origin /api and falls
// back to standalone mode (client-side generation, localStorage saves),
// which is how the static GitHub Pages demo works.
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE || '/',
  server: {
    port: 5173,
    fs: { allow: ['..'] },
    proxy: {
      '/api': 'http://localhost:4000'
    }
  }
});
