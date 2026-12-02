import type { TourDTO } from '@cirrus/db/types';

/**
 * DEMO ONLY: made-up "someone just booked" notices. Nothing here reads real bookings; names, countries and
 * times are random. Turn it off with VITE_BOOKING_PULSE=off, and replace it with real recent bookings
 * before the site goes live to customers.
 */

export type BookingPulse = {
  name: string;
  country: string;
  flag: string;
  tourId: string;
  tourName: string;
  photoUrl: string | null;
  travellers: number;
  minutesAgo: number;
};

type Random = () => number;

const travellers: ReadonlyArray<readonly [name: string, country: string, flag: string]> = [
  ['Emma', 'Germany', '🇩🇪'],
  ['Lukas', 'Austria', '🇦🇹'],
  ['Sophie', 'France', '🇫🇷'],
  ['James', 'United Kingdom', '🇬🇧'],
  ['Olivia', 'Australia', '🇦🇺'],
  ['Noah', 'United States', '🇺🇸'],
  ['Mia', 'Canada', '🇨🇦'],
  ['Yuki', 'Japan', '🇯🇵'],
  ['Ji-woo', 'South Korea', '🇰🇷'],
  ['Lars', 'Netherlands', '🇳🇱'],
  ['Elena', 'Spain', '🇪🇸'],
  ['Marco', 'Italy', '🇮🇹'],
  ['Freja', 'Denmark', '🇩🇰'],
  ['Anna', 'Poland', '🇵🇱'],
  ['Wei', 'Singapore', '🇸🇬'],
  ['Chloe', 'New Zealand', '🇳🇿'],
  ['Matteo', 'Switzerland', '🇨🇭'],
  ['Ingrid', 'Norway', '🇳🇴'],
  ['Tom', 'Ireland', '🇮🇪'],
  ['Isabel', 'Portugal', '🇵🇹'],
];

const pick = <T,>(items: readonly T[], random: Random): T => items[Math.floor(random() * items.length)]!;
const between = (min: number, max: number, random: Random) => min + Math.floor(random() * (max - min + 1));

/** A random booking for one of the given tours, or null when there are none. Avoids repeating `previous`'s tour when it can. */
export function randomBooking(tours: readonly TourDTO[], random: Random = Math.random, previous?: BookingPulse | null): BookingPulse | null {
  if (tours.length === 0) return null;
  const pool = tours.length > 1 && previous ? tours.filter((tour) => tour.id !== previous.tourId) : tours;
  const tour = pick(pool, random);
  const [name, country, flag] = pick(travellers, random);
  return {
    name,
    country,
    flag,
    tourId: tour.id,
    tourName: tour.name,
    photoUrl: tour.photo?.url ?? tour.video?.posterUrl ?? null,
    travellers: between(1, Math.min(4, tour.maxGroup ?? 4), random),
    minutesAgo: between(1, 90, random),
  };
}

/** Milliseconds to wait before the next notice: a short first wait, then 15–40 s between notices. */
export function nextPulseDelay(first: boolean, random: Random = Math.random): number {
  return first ? between(6_000, 12_000, random) : between(15_000, 40_000, random);
}

export function timeAgo(minutes: number): string {
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
}
