import { api } from './api';

export type ReviewStatus = 'pending' | 'approved' | 'hidden';

export type AdminReview = {
  id: string;
  tourId: string | null;
  tourName: string | null;
  name: string;
  countryCode: string | null;
  rating: number;
  text: string;
  tripMonth: string | null;
  email: string | null;
  status: ReviewStatus;
  createdAt: string;
  moderatedAt: string | null;
  moderatedBy: string | null;
};

export type ReviewCounts = Record<ReviewStatus, number>;
export type ReviewListResponse = { items: AdminReview[]; nextCursor: string | null; counts: ReviewCounts };

export function reviewInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}

export function formatTripMonth(value: string | null): string {
  if (!value) return 'Trip month not provided';
  const [year, month] = value.split('-').map(Number);
  if (!year || !month) return value;
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

export function listReviews(status: ReviewStatus, cursor?: string): Promise<ReviewListResponse> {
  const params = new URLSearchParams({ status });
  if (cursor) params.set('cursor', cursor);
  return api<ReviewListResponse>(`/api/admin/reviews?${params}`);
}

export function changeReviewStatus(id: string, status: ReviewStatus): Promise<AdminReview> {
  return api<AdminReview>(`/api/admin/reviews/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { status },
  });
}

export function approvePendingFiveStars(): Promise<{ approved: number }> {
  return api<{ approved: number }>('/api/admin/reviews/approve-five-star', { method: 'POST' });
}
