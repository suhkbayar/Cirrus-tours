import { createRouter } from '@cirrus/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  getAdminDashboard: vi.fn(),
  getAdminBadges: vi.fn(),
}));

import { getAdminBadges, getAdminDashboard } from '@cirrus/db';
import { registerDashboard } from './dashboard.js';

const dashboard = {
  kpis: [
    { key: 'newBookings' as const, label: 'New bookings', value: 4, delta: '+1 vs previous 7 days' },
    { key: 'ordersPending' as const, label: 'Awaiting payment', value: 2, delta: '2 orders need attention' },
    { key: 'revenue' as const, label: 'Revenue, December', value: 250_000, delta: 'Paid and fulfilled orders' },
    { key: 'reviewsPending' as const, label: 'Reviews to moderate', value: 1, delta: 'Waiting for moderation' },
  ],
  newBookings: [
    {
      code: 'BK-ABCDEFGH',
      name: 'Test Traveller',
      country: null,
      tour: 'Gobi Desert Odyssey',
      date: '2027-06-01',
      partySize: 2,
      receivedAt: new Date('2026-12-01T10:00:00.000Z'),
    },
  ],
  pendingReviews: [],
  nextDepartures: [],
};
const badges = { bookingsNew: 4, ordersPending: 2, reviewsPending: 1 };

function testRouter() {
  const router = createRouter();
  router.use('/api/admin', (context) => {
    const role = context.request.headers.get('x-test-role');
    if (!role) return new Response('unauthenticated', { status: 401 });
    context.locals.user = { id: `user-${role}`, name: 'Test', email: 'test@example.com', role };
  });
  registerDashboard(router);
  return router;
}

function send(path: string, role: string | null = 'staff') {
  const headers: Record<string, string> = {};
  if (role) headers['x-test-role'] = role;
  return testRouter().handle(new Request(`http://localhost${path}`, { headers }));
}

describe('admin dashboard routes (stubbed database)', () => {
  beforeEach(() => {
    vi.mocked(getAdminDashboard).mockResolvedValue(dashboard);
    vi.mocked(getAdminBadges).mockResolvedValue(badges);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('protects both endpoints with the shared admin guard', async () => {
    expect((await send('/api/admin/dashboard', null)).status).toBe(401);
    expect((await send('/api/admin/badges', null)).status).toBe(401);
    expect(getAdminDashboard).not.toHaveBeenCalled();
    expect(getAdminBadges).not.toHaveBeenCalled();
  });

  it('returns the uncached dashboard', async () => {
    const response = await send('/api/admin/dashboard');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = await response.json();
    expect(body).toMatchObject({
      newBookings: [{ code: 'BK-ABCDEFGH', receivedAt: '2026-12-01T10:00:00.000Z' }],
    });
    expect(body.kpis).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'newBookings', value: 4 }),
        expect.objectContaining({ key: 'ordersPending', value: 2 }),
      ]),
    );
    expect(getAdminDashboard).toHaveBeenCalledExactlyOnceWith();
  });

  it('returns exact uncached sidebar badge counts', async () => {
    const response = await send('/api/admin/badges');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(badges);
    expect(getAdminBadges).toHaveBeenCalledExactlyOnceWith();
  });
});
