import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ADMIN_GEAR_ERROR_STATUS,
  AdminGearError,
  createGear,
  gearActiveSchema,
  gearCreateSchema,
  gearIdSchema,
  gearOrderSchema,
  gearUpdateSchema,
  getAdminGear,
  listAdminGear,
  reorderGear,
  setGearActive,
  updateGear,
  type AdminGearItem,
  type GearUpdateInput,
} from './admin-gear.js';
import { getGearByIds, listActiveGear } from './catalog.js';
import { getDb } from './client.js';
import { gearItems } from './schema/index.js';
import { describeDb } from './test/db.js';

const base = { nameEn: 'Headlamp', whyEn: 'Dark nights in the ger camp.', priceCents: 1800 };

describe('gear id rules', () => {
  it.each(['ab', 'headlamp', 'down-jacket', 'm3', '2-pack', 'a'.repeat(40)])('accepts %s', (id) => {
    expect(gearIdSchema.safeParse(id).success).toBe(true);
  });

  it.each([
    ['too short', 'a'],
    ['too long', 'a'.repeat(41)],
    ['uppercase', 'Headlamp'],
    ['space', 'head lamp'],
    ['underscore', 'head_lamp'],
    ['leading hyphen', '-headlamp'],
    ['trailing hyphen', 'headlamp-'],
    ['slash', 'gear/headlamp'],
    ['non-ascii', 'шар'],
    ['reserved route word', 'order'],
    ['empty', ''],
  ])('rejects %s', (_label, id) => {
    expect(gearIdSchema.safeParse(id).success).toBe(false);
  });
});

describe('gear input schemas', () => {
  it('create fills defaults: not merch, not essential, no tags, no photo', () => {
    const parsed = gearCreateSchema.parse({ id: 'headlamp', ...base });
    expect(parsed).toMatchObject({
      nameMn: null,
      whyMn: null,
      merch: false,
      essential: false,
      regions: [],
      seasons: [],
      interests: [],
      photoUrl: '',
    });
  });

  it('create rejects a bad id, empty names and prices outside 0..100,000,000 or fractional', () => {
    expect(gearCreateSchema.safeParse({ id: 'Bad Id', ...base }).success).toBe(false);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, nameEn: '  ' }).success).toBe(false);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, whyEn: '' }).success).toBe(false);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, priceCents: -1 }).success).toBe(false);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, priceCents: 12.5 }).success).toBe(false);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, priceCents: 100_000_001 }).success).toBe(false);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, priceCents: 0 }).success).toBe(true);
  });

  it('only accepts known regions, seasons and interests', () => {
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, regions: ['gobi', 'altai'] }).success).toBe(true);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, regions: ['mars'] }).success).toBe(false);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, seasons: ['winter'] }).success).toBe(true);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, seasons: ['monsoon'] }).success).toBe(false);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, interests: ['Hiking'] }).success).toBe(true);
    expect(gearCreateSchema.safeParse({ id: 'ok', ...base, interests: ['hiking!'] }).success).toBe(false);
  });

  it('update needs updatedAt and ignores id (it is not editable)', () => {
    const body = { ...base, photoUrl: '', updatedAt: '2026-12-01T10:00:00.000Z' };
    const parsed = gearUpdateSchema.parse({ ...body, id: 'other' });
    expect('id' in parsed).toBe(false);
    expect(gearUpdateSchema.safeParse({ ...body, updatedAt: undefined }).success).toBe(false);
    expect(gearUpdateSchema.safeParse({ ...body, updatedAt: 'yesterday' }).success).toBe(false);
  });

  it('active and order bodies', () => {
    expect(gearActiveSchema.safeParse({ active: false }).success).toBe(true);
    expect(gearActiveSchema.safeParse({ active: 'yes' }).success).toBe(false);
    expect(gearOrderSchema.safeParse({ ids: ['a1', 'b2'] }).success).toBe(true);
    expect(gearOrderSchema.safeParse({ ids: [] }).success).toBe(false);
  });
});

describe('AdminGearError', () => {
  it('maps each code to its HTTP status', () => {
    expect(ADMIN_GEAR_ERROR_STATUS).toEqual({
      GEAR_NOT_FOUND: 404,
      GEAR_ID_TAKEN: 409,
      STALE_GEAR: 409,
      PHOTO_REQUIRED: 422,
      VALIDATION_FAILED: 422,
    });
    const error = new AdminGearError('STALE_GEAR', 'x');
    expect(error.status).toBe(409);
    expect(error.name).toBe('AdminGearError');
  });
});

const PHOTO = 'https://example.com/t44-test.jpg';

/** The body of a PUT for the item as it is now, with changes on top. */
function editOf(item: AdminGearItem, changes: Partial<GearUpdateInput> = {}): GearUpdateInput {
  return {
    nameEn: item.nameEn,
    nameMn: item.nameMn,
    whyEn: item.whyEn,
    whyMn: item.whyMn,
    priceCents: item.priceCents,
    merch: item.merch,
    essential: item.essential,
    regions: item.regions,
    seasons: item.seasons,
    interests: item.interests,
    photoUrl: item.photoUrl,
    updatedAt: item.updatedAt,
    ...changes,
  };
}

describeDb('admin gear (database)', () => {
  // Only the ids this run created are ever deleted.
  const createdIds: string[] = [];

  async function make(overrides: Partial<Parameters<typeof createGear>[0]> = {}) {
    const id = `t44-test-${randomUUID().slice(0, 8)}`;
    createdIds.push(id);
    return createGear(gearCreateSchema.parse({ id, nameEn: 'Test item', whyEn: 'Because.', priceCents: 1200, ...overrides }));
  }

  /** Photo set and switched on, as an editor would do it. */
  async function makeActive(price = 1200) {
    const created = await make({ priceCents: price });
    const withPhoto = await updateGear(created.id, editOf(created, { photoUrl: PHOTO }));
    return setGearActive(withPhoto.id, true);
  }

  afterEach(async () => {
    if (createdIds.length > 0) await getDb().delete(gearItems).where(inArray(gearItems.id, createdIds));
    createdIds.length = 0;
  });

  it('creates an inactive item without a photo, last in the list', async () => {
    const before = await listAdminGear();
    const item = await make({ regions: ['gobi'], interests: ['Hiking'] });
    expect(item).toMatchObject({
      nameEn: 'Test item',
      priceCents: 1200,
      photoUrl: '',
      active: false,
      regions: ['gobi'],
      seasons: [],
      interests: ['Hiking'],
    });
    expect(item.sortOrder).toBeGreaterThanOrEqual(Math.max(-1, ...before.map((row) => row.sortOrder)) + 1);
    expect((await getAdminGear(item.id)).id).toBe(item.id);
  });

  it('rejects a duplicate id with GEAR_ID_TAKEN', async () => {
    const item = await make();
    await expect(
      createGear(gearCreateSchema.parse({ id: item.id, nameEn: 'Again', whyEn: 'Dup', priceCents: 1 })),
    ).rejects.toMatchObject({ code: 'GEAR_ID_TAKEN', fields: { id: 'Already taken' } });
  });

  it('answers GEAR_NOT_FOUND for an unknown id on every call', async () => {
    const missing = 't44-test-missing';
    await expect(getAdminGear(missing)).rejects.toMatchObject({ code: 'GEAR_NOT_FOUND' });
    const item = await make();
    await expect(updateGear(missing, editOf(item))).rejects.toMatchObject({ code: 'GEAR_NOT_FOUND' });
    await expect(setGearActive(missing, false)).rejects.toMatchObject({ code: 'GEAR_NOT_FOUND' });
  });

  it('updates with the loaded updatedAt and bumps it', async () => {
    const item = await make();
    const saved = await updateGear(item.id, editOf(item, { nameEn: 'Renamed', priceCents: 3400, regions: ['altai'] }));
    expect(saved).toMatchObject({ nameEn: 'Renamed', priceCents: 3400, regions: ['altai'], id: item.id });
    expect(new Date(saved.updatedAt).getTime()).toBeGreaterThan(new Date(item.updatedAt).getTime());
    // The new value works as the next loaded value.
    const again = await updateGear(item.id, editOf(saved, { nameEn: 'Renamed twice' }));
    expect(again.nameEn).toBe('Renamed twice');
  });

  it('stores empty tag lists and blank Mongolian text as null', async () => {
    const item = await make({ regions: ['gobi'] });
    const saved = await updateGear(item.id, editOf(item, { regions: [], nameMn: '', whyMn: '' }));
    expect(saved).toMatchObject({ regions: [], nameMn: null, whyMn: null });
    const [row] = await getDb().select().from(gearItems).where(inArray(gearItems.id, [item.id]));
    expect(row.regions).toBeNull();
  });

  it('refuses a stale update with STALE_GEAR and writes nothing', async () => {
    const item = await make();
    const saved = await updateGear(item.id, editOf(item, { nameEn: 'First save' }));
    await expect(updateGear(item.id, editOf(item, { nameEn: 'Second save', priceCents: 9999 }))).rejects.toMatchObject({
      code: 'STALE_GEAR',
    });
    const current = await getAdminGear(item.id);
    expect(current).toMatchObject({ nameEn: 'First save', priceCents: 1200, updatedAt: saved.updatedAt });
  });

  it('cannot activate an item without a photo, and cannot take the photo from an active item', async () => {
    const item = await make();
    await expect(setGearActive(item.id, true)).rejects.toMatchObject({ code: 'PHOTO_REQUIRED' });
    expect((await getAdminGear(item.id)).active).toBe(false);

    const active = await makeActive();
    await expect(updateGear(active.id, editOf(active, { photoUrl: '' }))).rejects.toMatchObject({
      code: 'PHOTO_REQUIRED',
    });
    expect((await getAdminGear(active.id)).photoUrl).toBe(PHOTO);
  });

  it('deactivating hides an item from the storefront but not from the admin or order lookups', async () => {
    const item = await makeActive();
    expect((await listActiveGear()).some((gear) => gear.id === item.id)).toBe(true);

    const off = await setGearActive(item.id, false);
    expect(off.active).toBe(false);
    expect(new Date(off.updatedAt).getTime()).toBeGreaterThan(new Date(item.updatedAt).getTime());
    expect((await listActiveGear()).some((gear) => gear.id === item.id)).toBe(false);
    expect((await listAdminGear()).some((gear) => gear.id === item.id)).toBe(true);
    const looked = await getGearByIds([item.id]);
    expect(looked.map((gear) => gear.id)).toEqual([item.id]);

    await setGearActive(item.id, true);
    expect((await listActiveGear()).some((gear) => gear.id === item.id)).toBe(true);
  });

  it('a price change shows in the storefront list', async () => {
    const item = await makeActive(1200);
    await updateGear(item.id, editOf(item, { priceCents: 1999 }));
    const shown = (await listActiveGear()).find((gear) => gear.id === item.id);
    expect(shown?.priceCents).toBe(1999);
  });

  it('reorders every item, and rejects a partial, duplicated or unknown id set', async () => {
    const a = await make();
    const b = await make();
    const original = (await listAdminGear()).map((gear) => gear.id);
    try {
      const reversed = [...original].reverse();
      const result = await reorderGear(reversed);
      expect(result.map((gear) => gear.id)).toEqual(reversed);
      expect((await listAdminGear()).map((gear) => gear.id)).toEqual(reversed);

      await expect(reorderGear(original.slice(1))).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      await expect(reorderGear([...original, a.id])).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      await expect(reorderGear([...original.slice(1), 'not-an-item'])).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
      });
      expect((await listAdminGear()).map((gear) => gear.id)).toEqual(reversed);
    } finally {
      await reorderGear(original);
    }
    expect((await getAdminGear(b.id)).updatedAt).toBe(b.updatedAt);
  });
});
