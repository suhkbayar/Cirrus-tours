import { fileURLToPath } from 'node:url';
import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { apiDevPlugin } from '@cirrus/server/vite';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  if (mode === 'test') {
    // Database tests run against the pre-launch database, configured in packages/db/.env locally; on CI the
    // variables are already set. loadEnvFile never overrides variables that are already set.
    try {
      process.loadEnvFile(fileURLToPath(new URL('../../packages/db/.env', import.meta.url)));
    } catch {
      // no .env file
    }
  }

  return {
    plugins: [react(), tailwindcss(), apiDevPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    // apps/web runs on 5173; keep admin on its own port so both can run under `yarn dev`.
    server: { port: 5174 },
    preview: { port: 4174 },
    test: {
      // Fixed values for the tests: they never read BETTER_AUTH_* from any .env file.
      env: {
        BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-0123456789',
        BETTER_AUTH_URL: 'http://localhost:5174',
      },
      // The last-owner tests count active owners across the whole table, so database test files run one at a time.
      fileParallelism: false,
      // Every database query is an HTTPS round trip.
      testTimeout: 30_000,
      hookTimeout: 30_000,
    },
  };
});
