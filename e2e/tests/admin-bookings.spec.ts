import { ADMIN_STATE, ADMIN_URL, e2eEmail, e2eName, expect, firstTourSlug, FORWARDED_FOR, test, WEB_URL } from '../helpers';

test.use({ baseURL: ADMIN_URL, storageState: ADMIN_STATE });

test('staff move a booking to Contacted and add a note', async ({ page, request }) => {
  // Make a booking of its own through the public API, so this spec does not depend on the planner spec.
  // Flexible dates, so there is no date to go stale.
  const tourSlug = await firstTourSlug(request);
  const created = await request.post(`${WEB_URL}/api/bookings`, {
    headers: { 'x-forwarded-for': FORWARDED_FOR },
    data: {
      direction: 'inbound',
      tourSlug,
      datesFlexible: true,
      adults: 2,
      children: 0,
      interests: [],
      notes: 'Created by the e2e suite.',
      gift: false,
      contact: { name: e2eName('Admin booking'), email: e2eEmail() },
      preferredChannel: 'email',
      gear: [],
    },
  });
  expect(created.status(), 'POST /api/bookings should create the booking').toBe(201);
  const { reference } = (await created.json()) as { reference: string };

  await page.goto('/bookings');
  const card = page.getByRole('article', { name: `Booking ${reference}` });
  await expect(card).toBeVisible();

  await card.getByRole('button', { name: 'Mark contacted' }).click();
  await expect(card).toBeHidden();

  await page.getByRole('tab', { name: /^Contacted/ }).click();
  const contacted = page.getByRole('article', { name: `Booking ${reference}` });
  await expect(contacted).toBeVisible();
  await expect(contacted).toContainText('Contacted');

  const note = `E2E staff note ${Date.now()}`;
  await contacted.getByLabel('Staff notes').fill(note);
  await contacted.getByLabel('Staff notes').blur();
  await expect(contacted.getByText('Saved')).toBeVisible();

  // After a reload the status and the note come from the database.
  await page.reload();
  await page.getByRole('tab', { name: /^Contacted/ }).click();
  const reloaded = page.getByRole('article', { name: `Booking ${reference}` });
  await expect(reloaded).toBeVisible();
  await expect(reloaded.getByLabel('Staff notes')).toHaveValue(note);
});
