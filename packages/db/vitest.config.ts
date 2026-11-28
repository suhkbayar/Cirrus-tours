import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Local runs read packages/db/.env; on CI and Vercel the variables are already set.
// loadEnvFile never overrides variables that are already set.
try {
  process.loadEnvFile(fileURLToPath(new URL('./.env', import.meta.url)));
} catch {
  // no .env file
}

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Every query is an HTTPS round trip to the database.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
