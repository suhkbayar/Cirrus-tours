import { e2eEmail, e2eName, expect, localDateIn, ORDER_REFERENCE, test } from '../helpers';

// The marketplace is hidden from the site until VITE_MARKETPLACE=on (apps/web/src/features.ts). Run this
// with the same variable set for the dev server and the test process.
test.skip(process.env.VITE_MARKETPLACE !== 'on', 'Marketplace is switched off (VITE_MARKETPLACE).');

test('adds two gear items and checks out with hotel delivery', async ({ page }) => {
  await page.goto('/marketplace');

  // Each Add button turns into a quantity control once clicked, so the next first Add is another item.
  const add = page.getByRole('button', { name: /^Add / });
  await expect(add.first()).toBeVisible();
  await add.first().click();
  await add.first().click();
  await expect(page.locator('.marketplace-bar')).toContainText('2 items');

  await page.getByRole('link', { name: 'Buy now' }).click();
  await expect(page).toHaveURL(/\/marketplace\/checkout$/);

  const form = page.locator('.checkout-form');
  await form.getByLabel('Full name', { exact: true }).fill(e2eName('Checkout'));
  await form.getByLabel('Email', { exact: true }).fill(e2eEmail());
  await form.getByLabel('Phone', { exact: true }).fill('+976 9911 2233');

  await form.getByRole('button', { name: 'Deliver to my hotel' }).click();
  await form.getByLabel('Hotel name and address').fill('E2E Test Hotel, Sukhbaatar Square, Ulaanbaatar');
  await form.getByLabel('Arrival date').fill(localDateIn(14));

  // Card is the default payment method.
  await expect(form.getByRole('radio', { name: /Card/ })).toBeChecked();
  await form.getByRole('button', { name: /^Pay / }).click();

  const heading = page.locator('#order-done-heading');
  await expect(heading).toHaveText(new RegExp(`^Order ${ORDER_REFERENCE.source} placed$`));
});
