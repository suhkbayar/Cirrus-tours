import type { BookingConfirmation, BookingRequest } from '@cirrus/db/types';
import { ApiError, apiFetch } from './client';

export type { BookingConfirmation, BookingRequest } from '@cirrus/db/types';

/** POST /api/bookings and return the new booking reference. */
export async function createBooking(request: BookingRequest): Promise<BookingConfirmation> {
  const confirmation = await apiFetch<Partial<BookingConfirmation> | null>('/api/bookings', {
    method: 'POST',
    body: request,
    expectStatus: 201,
  });

  if (!confirmation || typeof confirmation.reference !== 'string' || !confirmation.reference.trim() || confirmation.status !== 'new') {
    throw new ApiError(201, 'INVALID_RESPONSE', 'The server sent an unreadable answer.');
  }

  return { reference: confirmation.reference, status: confirmation.status };
}
