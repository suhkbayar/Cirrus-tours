import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ADMIN_URL } from './env';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

/** Runs the db cleanup script. It prints counts only, never the database URL. */
export function runCleanup(...args: string[]): void {
  execFileSync('yarn', ['--silent', 'workspace', '@cirrus/db', 'e2e:cleanup', ...args], { cwd: repoRoot, stdio: 'inherit' });
}

async function waitFor(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      // Any HTTP answer means the dev server is up; the pages themselves are checked by the specs.
      if (response.status < 500) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'request failed';
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`${url} did not answer within ${timeoutMs / 1000} s (${lastError}). Is \`yarn dev\` running the admin app?`);
}

export default async function globalSetup(): Promise<void> {
  // The script refuses unless DATABASE_URL points at the host in E2E_DB_HOST_ALLOW. Running it here, before any
  // spec writes a row, makes a wrong database fail the run early. It also removes rows an aborted run left behind.
  runCleanup();
  await waitFor(ADMIN_URL, 120_000);
}
