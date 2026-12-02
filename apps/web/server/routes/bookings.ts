import { BookingInputError, createBooking, getSettings } from '@cirrus/db';
import { DIETARY_OPTIONS, INTERESTS, type BookingConfirmation } from '@cirrus/db/types';
import { fakeReference, HttpError, isHoneypotTripped, json, rateLimit, readJson, z, type Router } from '@cirrus/server';
import { buildStaffEmail, buildTravellerEmail } from '../emails/booking.js';
import { sendAfterResponse, type OutgoingEmail } from '../emails/order.js';

const TIME_ZONE = 'Asia/Ulaanbaatar';
const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's date in Ulaanbaatar as YYYY-MM-DD. Reads the clock on every call. */
function todayInUlaanbaatar(): string {
  const parts = Object.fromEntries(dateFormat.formatToParts(new Date()).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** True for a real calendar date written as YYYY-MM-DD (rejects 2030-02-31). */
function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const realDate = z.string().refine(isRealDate, 'Use a real date as YYYY-MM-DD.');

const startDate = realDate
  // YYYY-MM-DD strings sort the same as the dates they name.
  .refine((value) => !isRealDate(value) || value >= todayInUlaanbaatar(), 'Choose today or a later date.');

/** An empty phone string means "no phone". */
const phone = z
  .string()
  .trim()
  .max(40)
  .optional()
  .transform((value) => value || undefined)
  .refine(
    (value) => value === undefined || (value.length >= 5 && /^[0-9 +\-()]+$/.test(value)),
    'Use 5 to 40 digits, spaces and + - ( ) only.',
  );

const bookingSchema = z
  .object({
    direction: z.enum(['inbound', 'outbound']),
    tourSlug: z.string().trim().min(1).max(100).optional(),
    departureId: z.uuid().optional(),
    destination: z.string().trim().min(1).max(200).optional(),
    dateFrom: startDate.optional(),
    dateTo: realDate.optional(),
    datesFlexible: z.boolean(),
    adults: z.number().int().min(1).max(50),
    children: z.number().int().min(0).max(50).default(0),
    interests: z
      .array(z.enum(INTERESTS))
      .max(10)
      .default([])
      .refine((list) => new Set(list).size === list.length, 'Each interest can only appear once.'),
    dietary: z
      .array(z.enum(DIETARY_OPTIONS))
      .min(1, 'Choose your dietary needs, or None.')
      .max(DIETARY_OPTIONS.length)
      .refine((list) => new Set(list).size === list.length, 'Each option can only appear once.'),
    dietaryOther: z.string().trim().max(500).default(''),
    // A missing note is an empty one.
    notes: z.string().max(2000).default(''),
    gift: z.boolean().default(false),
    contact: z.object({
      name: z.string().trim().min(1).max(120),
      email: z.string().trim().max(254).pipe(z.email()),
      phone,
    }),
    preferredChannel: z.enum(['email', 'whatsapp', 'phone']).default('email'),
    gear: z
      .array(
        z.object({
          id: z.string().min(1).max(100),
          quantity: z.number().int().min(1).max(20),
        }),
      )
      .max(30)
      .default([])
      .superRefine((items, ctx) => {
        const seen = new Set<string>();
        items.forEach((item, index) => {
          if (seen.has(item.id)) ctx.addIssue({ code: 'custom', message: 'Each item can only appear once.', path: [index] });
          seen.add(item.id);
        });
      }),
    // Honeypot: a hidden form field that people never fill in. See the handler.
    website: z.string().max(500).optional(),
  })
  .superRefine((booking, ctx) => {
    const add = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', message, path });

    if (booking.direction === 'outbound') {
      if (!booking.destination) add(['destination'], 'Tell us where you want to go.');
      if (booking.tourSlug !== undefined) add(['tourSlug'], 'A trip abroad cannot be tied to a tour.');
      if (booking.departureId !== undefined) add(['departureId'], 'A trip abroad cannot be tied to a departure.');
    }
    if (booking.departureId !== undefined && booking.tourSlug === undefined) {
      add(['departureId'], 'Choose a tour for this departure.');
    }

    if (booking.dateTo !== undefined && booking.dateFrom === undefined) {
      add(['dateTo'], 'Add a start date first.');
    } else if (booking.dateTo !== undefined && booking.dateFrom !== undefined && booking.dateTo < booking.dateFrom) {
      add(['dateTo'], 'The end date cannot be before the start date.');
    }
    if (!booking.datesFlexible && booking.dateFrom === undefined) {
      add(['dateFrom'], 'Choose a start date, or say your dates are flexible.');
    }

    if (booking.dietary.includes('None') && booking.dietary.length > 1) {
      add(['dietary'], 'None cannot be combined with other options.');
    }
    if (booking.dietary.includes('Other') && !booking.dietaryOther) {
      add(['dietaryOther'], 'Tell us about your dietary needs or allergies.');
    }

    if (booking.preferredChannel !== 'email' && booking.contact?.phone === undefined) {
      add(['contact', 'phone'], 'A phone number is needed for this contact method.');
    }
  })
  // Only outbound trips have a free-text destination, and only 'Other' keeps its dietary text.
  .transform(({ destination, dietaryOther, ...booking }) => ({
    ...booking,
    ...(booking.direction === 'outbound' ? { destination } : {}),
    ...(booking.dietary.includes('Other') ? { dietaryOther } : {}),
  }));

/** 5 booking requests per client per 10 minutes. Every POST counts, valid or not. */
const limitBookings = rateLimit({ bucket: 'bookings', limit: 5, windowSeconds: 600 });

/**
 * POST /api/bookings. The browser sends a tour slug, a departure id and gear ids with quantities; the tour name
 * and the gear names and prices come from the database. A tour or departure the database rejects is a 422.
 * The response never repeats contact details. A filled `website` field is a bot: it gets the normal 201 with a
 * made-up reference, and nothing is stored or emailed.
 */
export function registerBookings(router: Router) {
  router.post('/api/bookings', async (context) => {
    await limitBookings(context);
    const { request } = context;
    const { website, ...booking } = await readJson(request, bookingSchema);

    if (isHoneypotTripped(website)) {
      const fake: BookingConfirmation = { reference: fakeReference('BK'), status: 'new' };
      return json(fake, { status: 201, headers: { 'cache-control': 'no-store' } });
    }

    let created;
    try {
      created = await createBooking(booking);
    } catch (error) {
      if (error instanceof BookingInputError) {
        throw new HttpError(422, 'BOOKING_INVALID', 'Please check the highlighted fields.', error.fields);
      }
      throw error;
    }

    // The request is stored. Nothing below may turn the 201 into an error.
    try {
      const settings = await getSettings();
      const input = { ...booking, code: created.code };
      const emails = [buildTravellerEmail(input, settings), buildStaffEmail(input, settings)].filter(
        (email): email is OutgoingEmail => email !== undefined,
      );
      await sendAfterResponse('booking', created.code, emails);
    } catch {
      console.error(`booking email failed code=${created.code}`);
    }

    const confirmation: BookingConfirmation = { reference: created.code, status: 'new' };
    return json(confirmation, { status: 201, headers: { 'cache-control': 'no-store' } });
  });
}
