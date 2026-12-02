import { describe, expect, it } from 'vitest';
import { buildAdminBadges, buildDashboardKpis, dashboardDateRanges } from './dashboard.js';

describe('dashboard KPI maths', () => {
  it('compares rolling seven-day booking windows and preserves revenue cents', () => {
    const kpis = buildDashboardKpis({
      newBookings: 8,
      previousNewBookings: 5,
      ordersPending: 2,
      revenueCents: 1_234_567,
      reviewsPending: 3,
      monthLabel: 'December',
    });

    expect(kpis).toEqual([
      { key: 'newBookings', label: 'New bookings', value: 8, delta: '+3 vs previous 7 days' },
      { key: 'ordersPending', label: 'Awaiting payment', value: 2, delta: '2 orders need attention' },
      { key: 'revenue', label: 'Revenue, December', value: 1_234_567, delta: 'Paid and fulfilled orders' },
      { key: 'reviewsPending', label: 'Reviews to moderate', value: 3, delta: 'Waiting for moderation' },
    ]);
  });

  it('describes a decline and unchanged week without losing the sign', () => {
    expect(
      buildDashboardKpis({
        newBookings: 2,
        previousNewBookings: 5,
        ordersPending: 0,
        revenueCents: 0,
        reviewsPending: 0,
        monthLabel: 'January',
      }).map((kpi) => kpi.delta),
    ).toEqual(['−3 vs previous 7 days', '0 orders need attention', 'Paid and fulfilled orders', 'All caught up']);

    expect(
      buildDashboardKpis({
        newBookings: 5,
        previousNewBookings: 5,
        ordersPending: 1,
        revenueCents: 0,
        reviewsPending: 0,
        monthLabel: 'January',
      })[0].delta,
    ).toBe('Same as previous 7 days');
  });
});

describe('Ulaanbaatar dashboard boundaries', () => {
  it('keeps the old month one millisecond before local midnight', () => {
    const ranges = dashboardDateRanges(new Date('2026-11-30T15:59:59.999Z'));
    expect(ranges.monthLabel).toBe('November');
    expect(ranges.monthStart.toISOString()).toBe('2026-10-31T16:00:00.000Z');
    expect(ranges.today).toBe('2026-11-30');
  });

  it('starts the new month at midnight in Asia/Ulaanbaatar', () => {
    const ranges = dashboardDateRanges(new Date('2026-11-30T16:00:00.000Z'));
    expect(ranges.monthLabel).toBe('December');
    expect(ranges.monthStart.toISOString()).toBe('2026-11-30T16:00:00.000Z');
    expect(ranges.today).toBe('2026-12-01');
    expect(ranges.currentSevenDaysStart.toISOString()).toBe('2026-11-23T16:00:00.000Z');
    expect(ranges.previousSevenDaysStart.toISOString()).toBe('2026-11-16T16:00:00.000Z');
  });
});

describe('dashboard badge counts', () => {
  it('normalizes driver count values and maps each status to its sidebar badge', () => {
    expect(buildAdminBadges({ bookingsNew: '4', ordersPending: 2, reviewsPending: '7' })).toEqual({
      bookingsNew: 4,
      ordersPending: 2,
      reviewsPending: 7,
    });
  });
});
