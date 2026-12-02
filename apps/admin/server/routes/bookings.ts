import {
  BookingTransitionError,
  bookingListQuerySchema,
  bookingUpdateSchema,
  countBookingsByStatus,
  getBookingByCode,
  listBookings,
  updateBooking,
} from '@cirrus/db';
import { HttpError, json, readJson, readQuery, type Router } from '@cirrus/server';
import { currentUser } from '../lib/session.js';

const noStore = { 'cache-control': 'no-store' };

/** Admin booking inbox: list with counts, detail, and status and notes updates. Guarded by /api/admin. */
export function registerBookings(router: Router): void {
  router.get('/api/admin/bookings', async (context) => {
    const query = readQuery(context.url, bookingListQuerySchema);
    const [{ items, nextCursor }, counts] = await Promise.all([listBookings(query), countBookingsByStatus()]);
    return json({ items, nextCursor, counts }, { headers: noStore });
  });

  router.get('/api/admin/bookings/:code', async (context) => {
    const booking = await getBookingByCode(context.params.code);
    if (!booking) throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
    return json(booking, { headers: noStore });
  });

  router.patch('/api/admin/bookings/:code', async (context) => {
    const patch = await readJson(context.request, bookingUpdateSchema);
    try {
      const booking = await updateBooking(context.params.code, patch, currentUser(context).id);
      if (!booking) throw new HttpError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
      return json(booking, { headers: noStore });
    } catch (error) {
      if (error instanceof BookingTransitionError) throw new HttpError(409, error.code, error.message);
      throw error;
    }
  });
}
