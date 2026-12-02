/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import vercel from './vercel.json' with { type: 'json' };

// `npm run preview` serves the same security headers as production, so the browser checks
// (smoke, interact, measure) run under the real Content-Security-Policy.
const prodHeaders = Object.fromEntries(
  vercel.headers.find((h) => h.source === '/(.*)')!.headers.map((h) => [h.key, h.value]),
);

export default defineConfig({
  plugins: [react()],
  // Preact runs the React API in ~4 kB instead of react-dom's ~42 kB gzip. The code keeps importing
  // 'react' (and its types); only the bundle changes. Remove these aliases to go back to React.
  resolve: {
    alias: [
      { find: 'react/jsx-runtime', replacement: 'preact/jsx-runtime' },
      { find: 'react/jsx-dev-runtime', replacement: 'preact/jsx-dev-runtime' },
      { find: /^react-dom\/client$/, replacement: 'preact/compat/client' },
      { find: /^react-dom$/, replacement: 'preact/compat' },
      { find: /^react$/, replacement: 'preact/compat' },
    ],
  },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, headers: prodHeaders },
  test: { include: ['src/**/*.test.ts'] },
});
