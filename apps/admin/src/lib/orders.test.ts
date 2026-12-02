import { describe, expect, it } from 'vitest';
import { ORDER_TRANSITIONS, allowedOrderTransitions, relativeTime, whatsappLink } from './orders';

describe('admin order helpers', () => {
  it('offers exactly the allowed status transitions', () => {
    expect(ORDER_TRANSITIONS).toEqual({
      pending_payment: ['paid', 'cancelled'],
      paid: ['fulfilled', 'cancelled'],
      fulfilled: [],
      cancelled: [],
    });
    expect(allowedOrderTransitions('fulfilled')).toEqual([]);
  });

  it('builds WhatsApp links from phone digits only', () => {
    expect(whatsappLink('+976 (99) 11-22-33')).toBe('https://wa.me/97699112233');
    expect(whatsappLink('no phone')).toBeNull();
  });

  it('formats relative order times', () => {
    const now = new Date('2026-12-01T12:00:00.000Z');
    expect(relativeTime('2026-12-01T10:00:00.000Z', now)).toBe('2 hours ago');
  });
});
