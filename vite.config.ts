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
    // Room for a few waits for pages loading on first use (see src/test/setup.ts).
    testTimeout: 20_000,
    // Unit and component tests only. The end-to-end tests in e2e/ run in a browser (Playwright).
    include: ['src/**/*.test.{ts,tsx}'],
    // `npm run test:coverage`, in CI: fails if coverage of the code that ships drops below these.
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/test/**',
        // Generated from the contracts, and the shadcn components, used as they come.
        'src/api/generated/**',
        'src/components/ui/**',
        // The fake API: development and tests only, never in a production build.
        'src/mocks/**',
        'src/features/*/mocks/**',
        // Startup wiring, run by the end-to-end tests instead.
        'src/main.tsx',
        'src/env.d.ts',
      ],
      reporter: ['text-summary', 'html'],
      // A little under what the tests reach, so coverage can't quietly slip. Stricter for
      // sign-in and the API client, where a gap is a security gap.
      thresholds: {
        statements: 90,
        branches: 84,
        functions: 89,
        lines: 91,
        'src/features/auth/**': { statements: 92, branches: 88, functions: 90, lines: 95 },
        'src/api/**': { statements: 90, branches: 84, functions: 80, lines: 95 },
      },
    },
  },
}));
