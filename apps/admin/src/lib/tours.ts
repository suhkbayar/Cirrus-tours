import type { RegionId } from '@cirrus/db/types';
import { api } from './api';

export type TourStatus = 'draft' | 'published' | 'archived';
export type TourStatusFilter = 'all' | TourStatus;

export type AdminTourListItem = {
  id: string;
  slug: string;
  status: TourStatus;
  nameEn: string;
  region: RegionId;
  days: number;
  priceFromCents: number | null;
  coverUrl: string | null;
  nextDepartureDate: string | null;
  upcomingDepartureCount: number;
  completeness: { en: number; mn: number };
  updatedAt: string;
};

export type TourCreateInput = {
  nameEn: string;
  /** Omitted by the New tour dialog; the server starts the tour in the first region. */
  region?: RegionId;
  days: number;
};

export type TourActionResult = {
  id: string;
  status: TourStatus;
  nameEn: string;
};

export const TOUR_REGIONS: readonly { id: RegionId; name: string }[] = [
  { id: 'gobi', name: 'Gobi Desert' },
  { id: 'altai', name: 'Altai Mountains' },
  { id: 'khuvsgul', name: 'Lake Khövsgöl' },
  { id: 'central', name: 'Central Mongolia' },
];

const regionNames = Object.fromEntries(TOUR_REGIONS.map((region) => [region.id, region.name])) as Record<
  RegionId,
  string
>;

export function tourMeta(region: RegionId, days: number): string {
  return `${regionNames[region]} · ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function tourPrice(priceFromCents: number | null): string {
  if (priceFromCents === null) return '—';
  const hasCents = priceFromCents % 100 !== 0;
  return `from ${new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(priceFromCents / 100)}`;
}

export function tourDates(nextDepartureDate: string | null, upcomingDepartureCount: number): string {
  if (!nextDepartureDate || upcomingDepartureCount < 1) return 'No dates';

  const date = new Date(`${nextDepartureDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return 'No dates';

  const formatted = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
  const more = upcomingDepartureCount - 1;
  return `Next ${formatted}${more > 0 ? ` · ${more} more` : ''}`;
}

export function listTours(status: TourStatusFilter): Promise<AdminTourListItem[]> {
  const query = status === 'all' ? '' : `?status=${encodeURIComponent(status)}`;
  return api<AdminTourListItem[]>(`/api/admin/tours${query}`);
}

export function createTour(input: TourCreateInput): Promise<TourActionResult> {
  return api<TourActionResult>('/api/admin/tours', { body: input });
}

export function duplicateTour(id: string): Promise<TourActionResult> {
  return api<TourActionResult>(`/api/admin/tours/${encodeURIComponent(id)}/duplicate`, { method: 'POST' });
}

export function archiveTour(id: string): Promise<TourActionResult> {
  return api<TourActionResult>(`/api/admin/tours/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function restoreTour(id: string): Promise<TourActionResult> {
  return api<TourActionResult>(`/api/admin/tours/${encodeURIComponent(id)}/restore`, { method: 'POST' });
}
