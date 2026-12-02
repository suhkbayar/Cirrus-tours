import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test as setup } from '@playwright/test';
import { ADMIN_STATE, ADMIN_URL } from '../env';

/** Signs in once per run and saves the session. The admin specs reuse it, so Better Auth sees one sign-in. */
setup('sign in to the admin app', async ({ page }) => {
  const email = process.env.E2E_ADMIN_EMAIL;
  const password = process.env.E2E_ADMIN_PASSWORD;
  if (!email || !password) {
    // Names only: the values are never printed.
    throw new Error('Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to a dedicated staff account before running the e2e suite.');
  }

  await page.goto(`${ADMIN_URL}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.getByRole('alert')).toHaveCount(0);

  mkdirSync(dirname(ADMIN_STATE), { recursive: true });
  await page.context().storageState({ path: ADMIN_STATE });
});
