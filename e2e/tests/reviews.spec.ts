import { ADMIN_STATE, ADMIN_URL, e2eEmail, e2eName, expect, firstTourSlug, test, WEB_URL } from '../helpers';

test('a review is submitted, approved by staff and shown on the tour page', async ({ page, request, browser }) => {
  const slug = await firstTourSlug(request);
  const name = e2eName('Reviewer');
  // A unique token in the text, so the review can be found among real ones. 20 characters or more.
  const token = `e2e-review-${Date.now()}`;
  const text = `Smoke test review ${token}. Everything worked well.`;

  // Submit on the tour page as an anonymous visitor.
  await page.goto(`/tours/${slug}`);
  await page.getByRole('button', { name: 'Write a review' }).click();
  const dialog = page.getByRole('dialog', { name: 'Write a review' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByRole('radio', { name: '5 stars' }).check({ force: true });
  await dialog.getByLabel('Your review').fill(text);
  await dialog.getByLabel('Email').fill(e2eEmail());
  await dialog.getByRole('button', { name: 'Submit review' }).click();
  await expect(dialog.getByText('Your review will appear once our team has checked it.')).toBeVisible();

  // Not public yet.
  const before = await request.get(`${WEB_URL}/api/reviews`, { params: { tour: slug } });
  expect(await before.text()).not.toContain(token);

  // Approve it in the admin app. Only this review is approved: never "Approve all 5-star".
  const admin = await browser.newContext({ storageState: ADMIN_STATE, baseURL: ADMIN_URL });
  try {
    const adminPage = await admin.newPage();
    await adminPage.goto('/reviews');
    const card = adminPage.getByRole('article').filter({ hasText: name });
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Approve' }).click();
    await expect(card).toBeHidden();
  } finally {
    await admin.close();
  }

  // Ask the API directly: the browser and any CDN cache stay out of the way.
  await expect
    .poll(async () => (await (await request.get(`${WEB_URL}/api/reviews`, { params: { tour: slug } })).text()).includes(token), {
      message: 'the approved review should be listed by GET /api/reviews',
      timeout: 30_000,
    })
    .toBe(true);

  await page.goto(`/tours/${slug}`);
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByText(token)).toBeVisible();
});
