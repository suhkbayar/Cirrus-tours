import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { seedCatalog, type SeedSummary } from '../src/seed/catalog.js';

try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch {
  // no .env file
}

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const yes = args.has('--yes');
const expectNoop = args.has('--expect-noop');

async function confirmForce(): Promise<boolean> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('Refusing --force without an interactive terminal. Pass --yes to confirm.');
    return false;
  }

  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question('Re-apply the catalog snapshot and overwrite matching rows? Type "yes" to continue: ');
  prompt.close();
  return answer.trim().toLowerCase() === 'yes';
}

const tables: Array<[string, keyof SeedSummary]> = [
  ['tours', 'tours'],
  ['tour_photos', 'tourPhotos'],
  ['tour_days', 'tourDays'],
  ['gear_items', 'gearItems'],
];

async function main() {
  if (force && !yes && !(await confirmForce())) {
    process.exitCode = 1;
    return;
  }

  const summary = await seedCatalog({ force });
  for (const [table, key] of tables) {
    const counts = summary[key];
    console.log(`${table}: ${counts.inserted} inserted, ${counts.skipped} skipped`);
  }

  const inserted = tables.reduce((total, [, key]) => total + summary[key].inserted, 0);
  // The non-force path never updates rows. A force run always reapplies this non-empty snapshot.
  if (expectNoop && (inserted > 0 || force)) process.exitCode = 1;
}

main().catch(() => {
  console.error('Catalog seed failed.');
  process.exitCode = 1;
});
