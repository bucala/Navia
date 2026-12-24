import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command }) => {
  // A shell-level NODE_ENV=development would otherwise make `vite build`
  // bundle React's development build (≈60 % larger, with dev-only checks).
  // Forcing it here works on every OS, unlike an inline `NODE_ENV=…` prefix
  // in the npm script, which Windows shells don't understand.
  if (command === 'build') process.env.NODE_ENV = 'production';

  // Pages serves only static files: without the Worker's URL every /api call
  // (profile, decks, online play) would hit the static site and fail.
  if (command === 'build' && process.env.CF_PAGES && !process.env.VITE_API_BASE) {
    console.warn('\n⚠ VITE_API_BASE is not set for this Pages build — online play and profiles will not work.\n');
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      // `npm run dev:worker` runs the Cloudflare Worker on :8787.
      proxy: {
        '/api': { target: 'http://localhost:8787', ws: true },
      },
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
