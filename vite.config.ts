import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

/** Short commit of this build: from CI if set, else from the local checkout. */
function gitCommit(): string {
  const fromCi = process.env.GITHUB_SHA;
  if (fromCi) return fromCi.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'unknown';
  }
}

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    tailwindcss(),
    // The fake API's worker script, for the development server only. With `vite build` the
    // plugin isn't loaded, so the worker is never copied into a production deploy.
    // 'worker-only': we start the worker ourselves with the stable setupWorker API (src/main.tsx).
    ...(command === 'serve' ? [msw({ mode: 'worker-only' })] : []),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // The chart library (ECharts) is one chunk of about 550 kB, 190 kB gzipped, loaded only
    // with the first chart. Everything the app needs to start is well under this.
    chunkSizeWarningLimit: 600,
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __GIT_COMMIT__: JSON.stringify(gitCommit()),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    // Dates and times show the same in every test run, wherever the machine is.
    env: { TZ: 'UTC' },
  },
}));
