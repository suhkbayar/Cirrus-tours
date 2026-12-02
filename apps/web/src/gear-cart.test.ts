import type { GearItemDTO } from '@cirrus/db/types';
import { describe, expect, it } from 'vitest';
import { parseGearCart, summarizeCart, validateGearCart } from './gear-cart';

const item = (id: string, active = true, priceCents = 500): GearItemDTO => ({
  id,
  active,
  priceCents,
  name: id,
  why: 'Useful on the road',
  photoUrl: '/gear/' + id + '.webp',
});

describe('gear cart catalog validation', () => {
  it('restores the pre-catalog persisted shape and keeps the quantity limit', () => {
    expect(parseGearCart(JSON.stringify({ poncho: 2, bottle: 99, invalid: '3', zero: 0 }))).toEqual({
      poncho: 2,
      bottle: 20,
    });
  });

  it('drops missing and inactive ids when the catalog arrives', () => {
    const saved = { poncho: 2, retired: 1, missing: 4 };
    expect(validateGearCart(saved, [item('poncho'), item('retired', false)])).toEqual({ poncho: 2 });
  });

  it('summarizes only active catalog items at current API prices', () => {
    expect(summarizeCart({ poncho: 2, retired: 3, missing: 1 }, [item('poncho', true, 700), item('retired', false, 100)]))
      .toEqual({ items: [{ item: item('poncho', true, 700), quantity: 2 }], count: 2, totalCents: 1400 });
  });
});
