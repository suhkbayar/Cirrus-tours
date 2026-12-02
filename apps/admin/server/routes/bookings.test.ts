import { createRouter } from '@cirrus/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  listBookings: vi.fn(),
  countBookingsByStatus: vi.fn(),
  getBookingByCode: vi.fn(),
  updateBooking: vi.fn(),
}));

import {
  BookingTransitionError,
  countBookingsByStatus,
  getBookingByCode,
  listBookings,
  updateBooking,
} from '@cirrus/db';
import { registerBookings } from './bookings.js';

const counts = { all: 4, new: 1, contacted: 1, confirmed: 1, cancelled: 1 };
const booking = {
  id: '2912d30c-6e77-4e20-bfee-d9ec61107cb8',
  code: 'BK-ABCDEFGH',
  status: 'new' as const,
  direction: 'inbound' as const,
  tourId: null,
  tourName: 'Gobi Explorer',
  departureId: null,
  destination: null,
  dateFrom: null,
  dateTo: null,
  datesFlexible: true,
  adults: 2,
  children: 1,
  interests: ['Culture'],
  dietary: ['Vegetarian'],
  dietaryOther: '',
  notes: 'We would love a quiet trip.',
  gift: false,
  contactName: 'Test Customer',
  contactEmail: 'customer@example.com',
  contactPhone: '+976 9911 2233',
  preferredChannel: 'email' as const,
  gear: [],
  staffNotes: '',
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
  statusChangedAt: new Date('2026-12-01T10:00:00.000Z'),
  statusChangedBy: null,
};

function testRouter() {
  const router = createRouter();
  router.use('/api/admin', (context) => {
    const role = context.request.headers.get('x-test-role');
    if (!role) return new Response('unauthenticated', { status: 401 });
    context.locals.user = { id: `user-${role}`, name: 'Test', email: 'test@example.com', role };
  });
  registerBookings(router);
  return router;
}

function send(method: string, path: string, body?: unknown, role: string | null = 'staff') {
  const headers: Record<string, string> = {};
  if (role) headers['x-test-role'] = role;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return testRouter().handle(
    new Request(`http://localhost${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
  );
}

describe('admin booking routes (stubbed database)', () => {
  beforeEach(() => {
    vi.mocked(listBookings).mockResolvedValue({ items: [booking], nextCursor: 'next-page' });
    vi.mocked(countBookingsByStatus).mockResolvedValue(counts);
    vi.mocked(getBookingByCode).mockResolvedValue(booking);
    vi.mocked(updateBooking).mockResolvedValue({ ...booking, status: 'contacted' });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('answers 401 when signed out and calls nothing', async () => {
    expect((await send('GET', '/api/admin/bookings', undefined, null)).status).toBe(401);
    expect((await send('PATCH', `/api/admin/bookings/${booking.code}`, { status: 'contacted' }, null)).status).toBe(401);
    expect(listBookings).not.toHaveBeenCalled();
    expect(updateBooking).not.toHaveBeenCalled();
  });

  it('lists uncached bookings with the status filter, cursor and counts', async () => {
    const cursor = Buffer.from(JSON.stringify({ createdAt: booking.createdAt.toISOString(), id: booking.id })).toString(
      'base64url',
    );
    const response = await send('GET', `/api/admin/bookings?status=new&cursor=${encodeURIComponent(cursor)}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ nextCursor: 'next-page', counts, items: [{ code: booking.code }] });
    expect(listBookings).toHaveBeenCalledWith({ status: 'new', cursor });
  });

  it('lists without a filter', async () => {
    expect((await send('GET', '/api/admin/bookings')).status).toBe(200);
    expect(listBookings).toHaveBeenCalledWith({});
  });

  it('rejects an invalid status or cursor with 422', async () => {
    expect((await send('GET', '/api/admin/bookings?status=archived')).status).toBe(422);
    expect((await send('GET', '/api/admin/bookings?cursor=broken')).status).toBe(422);
    expect(listBookings).not.toHaveBeenCalled();
  });

  it('returns a booking uncached', async () => {
    const response = await send('GET', `/api/admin/bookings/${booking.code}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ code: booking.code, tourName: 'Gobi Explorer' });
  });

  it('returns 404 BOOKING_NOT_FOUND for an unknown code', async () => {
    vi.mocked(getBookingByCode).mockResolvedValue(undefined);
    const response = await send('GET', '/api/admin/bookings/BK-NOTFOUND');
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('applies a patch with the signed-in user id', async () => {
    const response = await send('PATCH', `/api/admin/bookings/${booking.code}`, {
      status: 'contacted',
      staffNotes: 'Called, no answer.',
      ignored: true,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ status: 'contacted' });
    expect(updateBooking).toHaveBeenCalledWith(
      booking.code,
      { status: 'contacted', staffNotes: 'Called, no answer.' },
      'user-staff',
    );
  });

  it('returns 404 when the booking to update does not exist', async () => {
    vi.mocked(updateBooking).mockResolvedValue(undefined);
    const response = await send('PATCH', '/api/admin/bookings/BK-NOTFOUND', { staffNotes: 'x' });
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('rejects a bad status or oversized notes before calling the database', async () => {
    expect((await send('PATCH', `/api/admin/bookings/${booking.code}`, { status: 'archived' })).status).toBe(422);
    expect((await send('PATCH', `/api/admin/bookings/${booking.code}`, { staffNotes: 'x'.repeat(5001) })).status).toBe(422);
    expect(updateBooking).not.toHaveBeenCalled();
  });

  it.each(['INVALID_TRANSITION', 'DEPARTURE_FULL'] as const)('maps %s to 409', async (code) => {
    vi.mocked(updateBooking).mockRejectedValue(new BookingTransitionError(code, `Message for ${code}`));
    const response = await send('PATCH', `/api/admin/bookings/${booking.code}`, { status: 'confirmed' });
    expect(response.status).toBe(409);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: { code, message: `Message for ${code}` } });
  });

  it('turns unexpected errors into a safe 500', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(updateBooking).mockRejectedValue(new Error('secret database address'));
    const response = await send('PATCH', `/api/admin/bookings/${booking.code}`, { status: 'contacted' });
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('secret database address');
    spy.mockRestore();
  });
});
