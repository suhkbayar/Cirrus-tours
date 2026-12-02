import { describe, expect, it } from 'vitest';
import {
  applyOrder,
  centsToDollars,
  dollarsToCents,
  draftToCreate,
  draftToUpdate,
  emptyDraft,
  formatPrice,
  idError,
  isDirty,
  itemToUpdate,
  reorderedIds,
  suggestId,
  tagSummary,
  toDraft,
  upsertItem,
  validateDraft,
  type AdminGearItem,
} from './gear-model';

const item = (overrides: Partial<AdminGearItem> = {}): AdminGearItem => ({
  id: 'headlamp',
  nameEn: 'Headlamp',
  nameMn: null,
  whyEn: 'Dark nights in the ger camp.',
  whyMn: null,
  priceCents: 1800,
  photoUrl: 'https://example.com/headlamp.jpg',
  merch: false,
  essential: false,
  regions: [],
  seasons: [],
  interests: [],
  active: true,
  sortOrder: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.123Z',
  ...overrides,
});

describe('price', () => {
  it('shows cents as dollars', () => {
    expect(centsToDollars(1800)).toBe('18.00');
    expect(centsToDollars(5)).toBe('0.05');
    expect(centsToDollars(0)).toBe('0.00');
    expect(centsToDollars(123_456)).toBe('1234.56');
    expect(formatPrice(123_456)).toBe('$1,234.56');
    expect(formatPrice(1800)).toBe('$18.00');
  });

  it('reads what staff type as whole cents', () => {
    expect(dollarsToCents('18')).toBe(1800);
    expect(dollarsToCents('18.5')).toBe(1850);
    expect(dollarsToCents('18.50')).toBe(1850);
    expect(dollarsToCents(' $1,200.05 ')).toBe(120_005);
    expect(dollarsToCents('0')).toBe(0);
    expect(dollarsToCents('.5')).toBeNull();
  });

  it('never goes through floating point', () => {
    expect(dollarsToCents('0.29')).toBe(29);
    expect(dollarsToCents('19.99')).toBe(1999);
    expect(dollarsToCents('1.15')).toBe(115);
  });

  it.each(['', '  ', 'abc', '-5', '18.505', '1e3', '18,5', '1.', '$', '1000001'])('rejects %j', (text) => {
    expect(dollarsToCents(text)).toBeNull();
  });

  it('round-trips every cent value through the text box', () => {
    for (const cents of [0, 1, 99, 100, 101, 1999, 100_000, 99_999_999, 100_000_000]) {
      expect(dollarsToCents(centsToDollars(cents))).toBe(cents);
    }
  });
});

describe('ids', () => {
  it('accepts what the server accepts and rejects the rest', () => {
    for (const id of ['ab', 'headlamp', 'down-jacket', '2-pack', 'a'.repeat(40)]) expect(idError(id)).toBeNull();
    for (const id of ['', 'a', 'A1', 'head lamp', 'head_lamp', '-lamp', 'lamp-', 'order', 'a'.repeat(41), 'шар']) {
      expect(idError(id)).not.toBeNull();
    }
  });

  it('suggests an id from the English name', () => {
    expect(suggestId('Down Jacket (XL)')).toBe('down-jacket-xl');
    expect(suggestId('  Café  Mug ')).toBe('cafe-mug');
    expect(suggestId('Cirrus T-shirt')).toBe('cirrus-t-shirt');
  });

  it('suggests nothing when there is nothing usable, and never a reserved id', () => {
    expect(suggestId('')).toBe('');
    expect(suggestId('Хувцас')).toBe('');
    expect(suggestId('A')).toBe('');
    expect(suggestId('Order')).toBe('order-item');
  });

  it('keeps the suggestion within 40 characters and without a trailing hyphen', () => {
    const suggestion = suggestId(`${'word '.repeat(20)}end`);
    expect(suggestion.length).toBeLessThanOrEqual(40);
    expect(suggestion.endsWith('-')).toBe(false);
    expect(idError(suggestion)).toBeNull();
  });
});

describe('tag summary', () => {
  it('lists merch, essential, then regions and seasons by name', () => {
    expect(tagSummary(item({ merch: true, essential: true, regions: ['gobi', 'altai'], seasons: ['winter'] }))).toEqual([
      'Merch',
      'Essential',
      'Gobi Desert',
      'Altai Mountains',
      'Winter',
    ]);
  });

  it('is empty for an item that suits any region and season', () => {
    expect(tagSummary(item())).toEqual([]);
  });
});

describe('reordering', () => {
  const ids = ['a1', 'b2', 'c3', 'd4'];

  it('moves an item to the place of the one it is dropped on', () => {
    expect(reorderedIds(ids, 'a1', 'c3')).toEqual(['b2', 'c3', 'a1', 'd4']);
    expect(reorderedIds(ids, 'd4', 'a1')).toEqual(['d4', 'a1', 'b2', 'c3']);
  });

  it('changes nothing for the same or an unknown id', () => {
    expect(reorderedIds(ids, 'b2', 'b2')).toEqual(ids);
    expect(reorderedIds(ids, 'zz', 'b2')).toEqual(ids);
    expect(reorderedIds(ids, 'b2', 'zz')).toEqual(ids);
  });

  it('does not change the list it was given', () => {
    const copy = [...ids];
    reorderedIds(copy, 'a1', 'd4');
    expect(copy).toEqual(ids);
  });

  it('applies an order to items and renumbers sortOrder', () => {
    const items = [item({ id: 'a1', sortOrder: 0 }), item({ id: 'b2', sortOrder: 1 })];
    expect(applyOrder(items, ['b2', 'a1']).map((entry) => [entry.id, entry.sortOrder])).toEqual([
      ['b2', 0],
      ['a1', 1],
    ]);
  });

  it('replaces a saved item in place and appends a new one', () => {
    const items = [item({ id: 'a1' }), item({ id: 'b2' })];
    const renamed = item({ id: 'a1', nameEn: 'Renamed' });
    expect(upsertItem(items, renamed).map((entry) => entry.nameEn)).toEqual(['Renamed', 'Headlamp']);
    expect(upsertItem(items, item({ id: 'c3' })).map((entry) => entry.id)).toEqual(['a1', 'b2', 'c3']);
  });
});

describe('form draft', () => {
  it('shows the saved item with the price in dollars and blank Mongolian text', () => {
    expect(toDraft(item({ priceCents: 2550, nameMn: null }))).toMatchObject({
      id: 'headlamp',
      price: '25.50',
      nameMn: '',
      whyMn: '',
    });
  });

  it('turns a draft into the create payload: trimmed, cents, blank Mongolian as null', () => {
    const draft = {
      ...emptyDraft(),
      id: ' headlamp ',
      nameEn: ' Headlamp ',
      whyEn: ' Dark nights. ',
      nameMn: '  ',
      price: '18.5',
      regions: ['gobi' as const],
    };
    expect(draftToCreate(draft)).toEqual({
      id: 'headlamp',
      nameEn: 'Headlamp',
      nameMn: null,
      whyEn: 'Dark nights.',
      whyMn: null,
      priceCents: 1850,
      merch: false,
      essential: false,
      regions: ['gobi'],
      seasons: [],
      interests: [],
      photoUrl: '',
    });
  });

  it('puts the loaded updatedAt on the update payload and leaves the id out', () => {
    const body = draftToUpdate(toDraft(item()), '2026-12-01T10:00:00.123Z');
    expect(body.updatedAt).toBe('2026-12-01T10:00:00.123Z');
    expect(body).not.toHaveProperty('id');
    expect(body.priceCents).toBe(1800);
  });

  it('builds a photo-only update from the saved item', () => {
    const saved = item({ nameEn: 'Saved name', regions: ['central'] });
    const body = itemToUpdate(saved, { photoUrl: 'https://example.com/new.webp' });
    expect(body).toMatchObject({
      nameEn: 'Saved name',
      regions: ['central'],
      photoUrl: 'https://example.com/new.webp',
      updatedAt: saved.updatedAt,
    });
  });

  it('validates a new item: id, names and price', () => {
    expect(validateDraft(emptyDraft(), { creating: true })).toEqual({
      id: expect.any(String),
      nameEn: 'Required',
      whyEn: 'Required',
      priceCents: expect.any(String),
    });
    const ok = { ...emptyDraft(), id: 'headlamp', nameEn: 'Headlamp', whyEn: 'Dark.', price: '0' };
    expect(validateDraft(ok, { creating: true })).toEqual({});
  });

  it('does not check the id of an existing item', () => {
    const draft = { ...toDraft(item()), id: 'Not Valid' };
    expect(validateDraft(draft, { creating: false })).toEqual({});
  });

  it('knows whether the form differs from the saved item', () => {
    const saved = item({ regions: ['gobi', 'altai'] });
    expect(isDirty(toDraft(saved), saved)).toBe(false);
    expect(isDirty({ ...toDraft(saved), regions: ['altai', 'gobi'] }, saved)).toBe(false);
    expect(isDirty({ ...toDraft(saved), price: '18' }, saved)).toBe(false);
    expect(isDirty({ ...toDraft(saved), price: '19' }, saved)).toBe(true);
    expect(isDirty({ ...toDraft(saved), nameEn: 'Other' }, saved)).toBe(true);
    expect(isDirty({ ...toDraft(saved), regions: ['gobi'] }, saved)).toBe(true);
    expect(isDirty({ ...toDraft(saved), merch: true }, saved)).toBe(true);
  });

  it('treats a blank new form as unchanged', () => {
    expect(isDirty(emptyDraft(), null)).toBe(false);
    expect(isDirty({ ...emptyDraft(), nameEn: 'x' }, null)).toBe(true);
  });
});
