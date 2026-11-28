import { defineConfig } from 'drizzle-kit';

// Local runs read packages/db/.env; on CI and Vercel the variable is already set.
try {
  process.loadEnvFile('.env');
} catch {
  // no .env file
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL },
  strict: true,
});
