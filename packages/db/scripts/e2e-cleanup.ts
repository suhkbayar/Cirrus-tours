import { fileURLToPath } from 'node:url';
import { count, like, or } from 'drizzle-orm';
import { getDb } from '../src/client.js';
import { bookings, orders, reviews } from '../src/schema/index.js';

/**
 * Deletes the rows the Playwright suite (e2e/) created, and nothing else:
 *   - orders and bookings whose contact email matches `e2e+%@example.com` (order items go with their order),
 *   - reviews whose name starts with `E2E ` or whose email matches the same pattern.
 * It never touches rate_limits or any other table.
 *
 * It refuses to run unless the host in DATABASE_URL equals a host listed in E2E_DB_HOST_ALLOW (comma separated,
 * case-insensitive). It prints counts and host-free messages only, never the URL or any other secret.
 *
 * Usage: yarn workspace @cirrus/db e2e:cleanup [--check]
 *   --check  only runs the host guard
 * Exits 1 when the guard refuses, when a query fails, or when a matching row is still there afterwards.
 */

try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch {
  // no .env file
}

const EMAIL_PATTERN = 'e2e+%@example.com';
const NAME_PATTERN = 'E2E %';

function hostOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.toLowerCase() || undefined;
  } catch {
    return undefined;
  }
}

/** Returns a reason when the run must not continue, or undefined when the database host is allowed. */
function refusal(): string | undefined {
  const allowed = (process.env.E2E_DB_HOST_ALLOW ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return 'E2E_DB_HOST_ALLOW is not set. Set it to the database host the suite may write to.';

  const host = hostOf(process.env.DATABASE_URL);
  if (!host) return 'DATABASE_URL is not set or is not a valid URL.';
  if (!allowed.includes(host)) return 'The host in DATABASE_URL is not listed in E2E_DB_HOST_ALLOW.';
  return undefined;
}

const orderMatch = () => like(orders.contactEmail, EMAIL_PATTERN);
const bookingMatch = () => like(bookings.contactEmail, EMAIL_PATTERN);
const reviewMatch = () => or(like(reviews.name, NAME_PATTERN), like(reviews.email, EMAIL_PATTERN));

async function countLeft() {
  const db = getDb();
  const [[o], [b], [r]] = await Promise.all([
    db.select({ n: count() }).from(orders).where(orderMatch()),
    db.select({ n: count() }).from(bookings).where(bookingMatch()),
    db.select({ n: count() }).from(reviews).where(reviewMatch()),
  ]);
  return { orders: o?.n ?? 0, bookings: b?.n ?? 0, reviews: r?.n ?? 0 };
}

async function main() {
  const reason = refusal();
  if (reason) {
    console.error(`e2e cleanup refused: ${reason}`);
    process.exitCode = 1;
    return;
  }
  if (process.argv.includes('--check')) {
    console.log('e2e cleanup: database host is allowed.');
    return;
  }

  const db = getDb();
  const removedOrders = await db.delete(orders).where(orderMatch()).returning({ id: orders.id });
  const removedBookings = await db.delete(bookings).where(bookingMatch()).returning({ id: bookings.id });
  const removedReviews = await db.delete(reviews).where(reviewMatch()).returning({ id: reviews.id });
  console.log(
    `e2e cleanup: removed ${removedOrders.length} orders, ${removedBookings.length} bookings, ${removedReviews.length} reviews.`,
  );

  const left = await countLeft();
  if (left.orders + left.bookings + left.reviews > 0) {
    console.error(`e2e cleanup: rows are still there (orders ${left.orders}, bookings ${left.bookings}, reviews ${left.reviews}).`);
    process.exitCode = 1;
  }
}

main().catch(() => {
  // The error is not printed: a driver error can include the connection string.
  console.error('e2e cleanup failed.');
  process.exitCode = 1;
});
