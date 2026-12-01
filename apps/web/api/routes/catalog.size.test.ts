import { describe, expect, it } from 'vitest';

// Real database, no mock: this measures today's seeded catalogue. A local run reads packages/db/.env
// (never printed); on CI the variable is already set. loadEnvFile never overrides existing variables.
try {
  process.loadEnvFile(new URL('../../../../packages/db/.env', import.meta.url));
} catch {
  // no .env file
}

const MAX_BYTES = 150_000;

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb('GET /api/catalog size (real database)', () => {
  it('stays under 150 KB uncompressed with the seeded catalogue', async () => {
    const { GET } = await import('../index.js');

    const response = await GET(new Request('http://localhost/api/catalog'));
    const text = await response.text();
    const bytes = new TextEncoder().encode(text).length;
    const body = JSON.parse(text) as { tours: unknown[]; gear: unknown[] };

    console.info(`[catalog size] ${bytes} bytes, ${body.tours.length} tours, ${body.gear.length} gear items`);

    expect(response.status).toBe(200);
    expect(body.tours.length).toBeGreaterThan(0);
    expect(body.gear.length).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(MAX_BYTES);
  }, 30_000);
});
