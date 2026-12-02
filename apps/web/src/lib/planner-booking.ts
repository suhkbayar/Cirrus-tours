import type { BookingRequest } from '@cirrus/db/types';

export type PlannerBookingValues = {
  direction: BookingRequest['direction'];
  tourSlug?: string;
  departureId?: string;
  destination?: string;
  dateFrom?: Date;
  dateTo?: Date;
  datesFlexible: boolean;
  adults: number;
  children: number;
  interests: string[];
  dietary: string[];
  dietaryOther: string;
  notes: string;
  gift: boolean;
  contact: { name: string; email: string; phone?: string };
  preferredChannel: BookingRequest['preferredChannel'];
  gear: { id: string; quantity: number }[];
};

const pad = (value: number) => String(value).padStart(2, '0');

/** Format the calendar date the visitor picked without converting it through UTC. */
export function localDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Turn planner state into the exact POST /api/bookings body, omitting empty optional values. */
export function buildPlannerBooking(values: PlannerBookingValues): BookingRequest {
  const phone = values.contact.phone?.trim();
  const tourSlug = values.tourSlug?.trim();
  const departureId = values.departureId?.trim();
  const destination = values.destination?.trim();

  return {
    direction: values.direction,
    ...(values.direction === 'inbound' && tourSlug ? { tourSlug } : {}),
    ...(values.direction === 'inbound' && tourSlug && departureId ? { departureId } : {}),
    ...(values.direction === 'outbound' && destination ? { destination } : {}),
    ...(values.dateFrom ? { dateFrom: localDate(values.dateFrom) } : {}),
    ...(values.dateTo ? { dateTo: localDate(values.dateTo) } : {}),
    datesFlexible: values.datesFlexible,
    adults: values.adults,
    children: values.children,
    interests: [...values.interests],
    dietary: [...values.dietary],
    ...(values.dietary.includes('Other') ? { dietaryOther: values.dietaryOther.trim() } : {}),
    notes: values.notes.trim(),
    gift: values.gift,
    contact: {
      name: values.contact.name.trim(),
      email: values.contact.email.trim(),
      ...(phone ? { phone } : {}),
    },
    preferredChannel: values.preferredChannel,
    gear: values.gear.map(({ id, quantity }) => ({ id, quantity })),
  };
}
