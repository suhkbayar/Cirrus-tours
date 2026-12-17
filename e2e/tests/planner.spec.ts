import { BOOKING_REFERENCE, e2eEmail, e2eName, expect, test } from '../helpers';

test('plans a trip with a tour and dates (plus gear when the marketplace is on), and sends the request', async ({ page }) => {
  await page.goto('/plan');

  // Index 0 is "Build a custom itinerary", so index 1 is the first published tour.
  const tour = page.locator('#planner-tour');
  await expect(tour.locator('option')).not.toHaveCount(1);
  await tour.selectOption({ index: 1 });

  // Next month, so the days are all in the future whatever today's date is.
  await page.locator('#planner-dates').click();
  await page.locator('.rdp-button_next').click();
  const days = page.locator('.rdp-month').first().locator('.rdp-day:not(.rdp-disabled):not(.rdp-outside):not(.rdp-hidden) .rdp-day_button');
  await days.nth(9).click();
  await days.nth(11).click();
  await expect(page.locator('#planner-dates')).not.toContainText('Choose your travel dates');

  await page.getByRole('button', { name: 'Next step' }).click();

  // Gear step, only while the marketplace is on (VITE_MARKETPLACE): add one suggested item.
  if (process.env.VITE_MARKETPLACE === 'on') {
    await expect(page.getByRole('heading', { name: /^Pack right for / })).toBeVisible();
    await page.getByRole('button', { name: /^Add / }).first().click();
    await page.getByRole('button', { name: 'Next step' }).click();
  }

  // Brief step: contact details, then send.
  await expect(page.getByRole('heading', { name: 'Your trip brief' })).toBeVisible();
  await page.locator('#planner-contact-name').fill(e2eName('Planner'));
  await page.locator('#planner-contact-email').fill(e2eEmail());
  await page.getByRole('button', { name: 'Send to Cirrus Tours' }).click();

  await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible();
  await expect(page.locator('.brief-panel strong').filter({ hasText: BOOKING_REFERENCE })).toBeVisible();
});
