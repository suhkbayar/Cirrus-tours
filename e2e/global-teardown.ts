import { runCleanup } from './global-setup';

/** Deletes everything the run created. The script exits 1, and so does this, if an `e2e+` row is left. */
export default async function globalTeardown(): Promise<void> {
  runCleanup();
}
