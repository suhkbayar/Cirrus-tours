import { and, asc, eq, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { z } from 'zod';
import { getDb } from './client.js';
import { gearItems, type GearItem } from './schema/index.js';
import { INTERESTS, REGIONS, SEASONS, type Interest, type RegionId, type SeasonId } from './types.js';

/*
 * Admin gear (T44): the reads and writes behind the admin Gear page.
 *
 * Like admin-tours.ts this file cannot throw `HttpError` (@cirrus/db does not depend on @cirrus/server). It throws
 * `AdminGearError` and apps/admin/server/routes/gear.ts maps it with `ADMIN_GEAR_ERROR_STATUS`.
 *
 * First the shared contract (errors, input schemas, response shapes), then the database functions
 * (listAdminGear, getAdminGear, createGear, updateGear, setGearActive, reorderGear).
 */

// ---------------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------------

export const ADMIN_GEAR_ERROR_STATUS = {
  GEAR_NOT_FOUND: 404,
  GEAR_ID_TAKEN: 409,
  STALE_GEAR: 409,
  PHOTO_REQUIRED: 422,
  VALIDATION_FAILED: 422,
} as const;

export type AdminGearErrorCode = keyof typeof ADMIN_GEAR_ERROR_STATUS;

export const STALE_GEAR_MESSAGE = 'This item was changed by someone else. Reload to see their changes.';

export class AdminGearError extends Error {
  constructor(
    readonly code: AdminGearErrorCode,
    message: string,
    /** Dotted field path -> message, like the `fields` of a 422 from readJson. */
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'AdminGearError';
  }

  get status(): number {
    return ADMIN_GEAR_ERROR_STATUS[this.code];
  }
}

// ---------------------------------------------------------------------------------------------------
// Input schemas (shared by the route layer and the functions)
// ---------------------------------------------------------------------------------------------------

/** The id of an item is permanent: carts and order_items store it. */
export const GEAR_ID_PATTERN = /^[a-z0-9-]{2,40}$/;

/** Ids that would collide with a route (`PUT /api/admin/gear/order`). */
export const RESERVED_GEAR_IDS: readonly string[] = ['order'];

const MAX_PRICE_CENTS = 100_000_000;

const regionIds = REGIONS.map((region) => region.id) as [RegionId, ...RegionId[]];
const seasonIds = SEASONS.map((season) => season.id) as [SeasonId, ...SeasonId[]];

const text = (max: number) => z.string().trim().max(max);

export const gearIdSchema = z
  .string()
  .regex(GEAR_ID_PATTERN, 'Use 2-40 lowercase letters, digits or hyphens')
  .refine((id) => !id.startsWith('-') && !id.endsWith('-'), 'Must not start or end with a hyphen')
  .refine((id) => !RESERVED_GEAR_IDS.includes(id), 'This id is reserved');

/** Editable fields. An empty `regions`/`seasons`/`interests` array is stored as null, which means "any". */
const gearFields = {
  nameEn: text(120).min(1, 'Required'),
  nameMn: text(120).nullable().default(null),
  whyEn: text(500).min(1, 'Required'),
  whyMn: text(500).nullable().default(null),
  priceCents: z.number().int().min(0).max(MAX_PRICE_CENTS),
  merch: z.boolean().default(false),
  essential: z.boolean().default(false),
  regions: z.array(z.enum(regionIds)).max(regionIds.length).default([]),
  seasons: z.array(z.enum(seasonIds)).max(seasonIds.length).default([]),
  interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length).default([]),
};

export const gearCreateSchema = z.object({
  id: gearIdSchema,
  ...gearFields,
  /** Optional: a new item usually has no photo yet because uploads under gear/<id>/ need the row to exist. */
  photoUrl: z.string().trim().max(2000).default(''),
});

/** The whole editable document plus the `updatedAt` the editor loaded. `id` is not editable. */
export const gearUpdateSchema = z.object({
  ...gearFields,
  photoUrl: z.string().trim().max(2000),
  updatedAt: z.iso.datetime(),
});

export const gearActiveSchema = z.object({ active: z.boolean() });

/** Every item exactly once. */
export const gearOrderSchema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(500) });

export type GearCreateInput = z.infer<typeof gearCreateSchema>;
export type GearUpdateInput = z.infer<typeof gearUpdateSchema>;
export type GearActiveInput = z.infer<typeof gearActiveSchema>;
export type GearOrderInput = z.infer<typeof gearOrderSchema>;

// ---------------------------------------------------------------------------------------------------
// Response shapes (JSON: dates are ISO strings)
// ---------------------------------------------------------------------------------------------------

export type AdminGearItem = {
  id: string;
  nameEn: string;
  nameMn: string | null;
  whyEn: string;
  whyMn: string | null;
  priceCents: number;
  /** Empty string until a photo is uploaded; such an item cannot be active. */
  photoUrl: string;
  merch: boolean;
  essential: boolean;
  /** Empty array = any. */
  regions: RegionId[];
  seasons: SeasonId[];
  interests: Interest[];
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

// ---------------------------------------------------------------------------------------------------
// Database functions
// ---------------------------------------------------------------------------------------------------

const NOT_FOUND_MESSAGE = 'Gear item not found.';
const PHOTO_REQUIRED_MESSAGE = 'Upload a photo before the item can be active.';
const UNIQUE_VIOLATION = '23505';
const DIVISION_BY_ZERO = '22012';

type PgBatch = [BatchItem<'pg'>, ...BatchItem<'pg'>[]];

/** The Postgres SQLSTATE of an error, looking through Drizzle's cause chain. */
function pgCode(error: unknown): string | undefined {
  for (let current: unknown = error, depth = 0; current && depth < 5; depth++) {
    const code = typeof current === 'object' ? (current as { code?: unknown }).code : undefined;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/**
 * The next `updated_at`: at least 1 ms after the current value and truncated to milliseconds, so it always differs
 * from what an editor loaded and round-trips exactly through a JS Date.
 */
const bumpedUpdatedAt = sql`date_trunc('milliseconds', greatest(now(), ${gearItems.updatedAt} + interval '1 millisecond'))`;

/** True when the row's `updated_at`, truncated to milliseconds, equals what the editor loaded. */
const updatedAtIs = (loaded: Date) =>
  sql`date_trunc('milliseconds', ${gearItems.updatedAt}) = ${loaded.toISOString()}::timestamptz`;

const isRegion = (value: string): value is RegionId => REGIONS.some((region) => region.id === value);
const isSeason = (value: string): value is SeasonId => SEASONS.some((season) => season.id === value);
const isInterest = (value: string): value is Interest => (INTERESTS as readonly string[]).includes(value);

function toAdminGear(row: GearItem): AdminGearItem {
  return {
    id: row.id,
    nameEn: row.nameEn,
    nameMn: row.nameMn,
    whyEn: row.whyEn,
    whyMn: row.whyMn,
    priceCents: row.priceCents,
    photoUrl: row.photoUrl,
    merch: row.merch,
    essential: row.essential,
    regions: (row.regions ?? []).filter(isRegion),
    seasons: (row.seasons ?? []).filter(isSeason),
    interests: (row.interests ?? []).filter(isInterest),
    active: row.active,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** An empty tag list is stored as null ("any"); duplicates are dropped. */
const tagsOrNull = <T extends string>(tags: readonly T[]): T[] | null => (tags.length === 0 ? null : [...new Set(tags)]);

type EditableFields = Pick<
  GearUpdateInput,
  'nameEn' | 'nameMn' | 'whyEn' | 'whyMn' | 'priceCents' | 'merch' | 'essential' | 'regions' | 'seasons' | 'interests' | 'photoUrl'
>;

function editableColumns(input: EditableFields) {
  return {
    nameEn: input.nameEn,
    nameMn: input.nameMn === '' ? null : input.nameMn,
    whyEn: input.whyEn,
    whyMn: input.whyMn === '' ? null : input.whyMn,
    priceCents: input.priceCents,
    photoUrl: input.photoUrl,
    merch: input.merch,
    essential: input.essential,
    regions: tagsOrNull(input.regions),
    seasons: tagsOrNull(input.seasons),
    interests: tagsOrNull(input.interests),
  };
}

async function loadGear(id: string): Promise<GearItem | undefined> {
  const [row] = await getDb().select().from(gearItems).where(eq(gearItems.id, id));
  return row;
}

/** All items, inactive ones included, in display order. */
export async function listAdminGear(): Promise<AdminGearItem[]> {
  const rows = await getDb().select().from(gearItems).orderBy(asc(gearItems.sortOrder), asc(gearItems.nameEn));
  return rows.map(toAdminGear);
}

export async function getAdminGear(id: string): Promise<AdminGearItem> {
  const row = await loadGear(id);
  if (!row) throw new AdminGearError('GEAR_NOT_FOUND', NOT_FOUND_MESSAGE);
  return toAdminGear(row);
}

/**
 * A new item is inactive and goes last. Its photo usually comes later (uploads under gear/<id>/ need the row to
 * exist), so `photoUrl` may be '' until the editor sets it; only then can the item be activated.
 */
export async function createGear(input: GearCreateInput): Promise<AdminGearItem> {
  try {
    const [row] = await getDb()
      .insert(gearItems)
      .values({
        id: input.id,
        ...editableColumns(input),
        active: false,
        sortOrder: sql`coalesce((select max(${gearItems.sortOrder}) from ${gearItems}), -1) + 1`,
        updatedAt: sql`date_trunc('milliseconds', now())`,
      })
      .returning();
    return toAdminGear(row);
  } catch (error) {
    if (pgCode(error) === UNIQUE_VIOLATION) {
      throw new AdminGearError('GEAR_ID_TAKEN', 'Another item already uses this id.', { id: 'Already taken' });
    }
    throw error;
  }
}

/**
 * Replaces the editable fields in one UPDATE that only matches while `updated_at` still equals the value the
 * editor loaded, so the second of two saves gets 409 STALE_GEAR and writes nothing. An active item cannot lose
 * its photo (422 PHOTO_REQUIRED); deactivate it first.
 */
export async function updateGear(id: string, input: GearUpdateInput): Promise<AdminGearItem> {
  const loaded = new Date(input.updatedAt);
  const [row] = await getDb()
    .update(gearItems)
    .set({ ...editableColumns(input), updatedAt: bumpedUpdatedAt })
    .where(
      and(
        eq(gearItems.id, id),
        updatedAtIs(loaded),
        input.photoUrl === '' ? eq(gearItems.active, false) : undefined,
      ),
    )
    .returning();
  if (row) return toAdminGear(row);

  const current = await loadGear(id);
  if (!current) throw new AdminGearError('GEAR_NOT_FOUND', NOT_FOUND_MESSAGE);
  if (current.updatedAt.getTime() === loaded.getTime() && input.photoUrl === '' && current.active) {
    throw new AdminGearError('PHOTO_REQUIRED', 'Deactivate the item before removing its photo.', {
      photoUrl: 'Required while the item is active',
    });
  }
  throw new AdminGearError('STALE_GEAR', STALE_GEAR_MESSAGE);
}

/** Hides or shows an item on the storefront. Activating one without a photo is 422 PHOTO_REQUIRED. */
export async function setGearActive(id: string, active: boolean): Promise<AdminGearItem> {
  const [row] = await getDb()
    .update(gearItems)
    .set({ active, updatedAt: bumpedUpdatedAt })
    .where(and(eq(gearItems.id, id), active ? sql`${gearItems.photoUrl} <> ''` : undefined))
    .returning();
  if (row) return toAdminGear(row);

  const current = await loadGear(id);
  if (!current) throw new AdminGearError('GEAR_NOT_FOUND', NOT_FOUND_MESSAGE);
  throw new AdminGearError('PHOTO_REQUIRED', PHOTO_REQUIRED_MESSAGE, { photoUrl: 'Upload a photo first' });
}

/**
 * Stores the display order: `ids` must be every item exactly once. `sort_order` has no unique index, so one UPDATE
 * with the final positions is enough. Neon HTTP has no interactive transactions, so the statement is preceded by a
 * check in the same batch that fails (and rolls everything back) if the number of items changed meanwhile.
 * Does not bump `updated_at`: moving an item is not editing it.
 */
export async function reorderGear(ids: string[]): Promise<AdminGearItem[]> {
  const existing = await getDb().select({ id: gearItems.id }).from(gearItems);
  const known = new Set(existing.map((row) => row.id));
  const given = new Set(ids);
  if (given.size !== ids.length || ids.length !== known.size || ids.some((id) => !known.has(id))) {
    throw new AdminGearError('VALIDATION_FAILED', 'The order must list every item exactly once.', {
      ids: 'Reload the page: the list of items has changed',
    });
  }

  const db = getDb();
  const positions = ids.map((id, index) => sql`when ${id} then ${index}::int`);
  const statements: BatchItem<'pg'>[] = [
    db.execute(
      sql`select 1 / (case when (select count(*) from ${gearItems}) = ${ids.length} then 1 else 0 end) as ok`,
    ),
    db
      .update(gearItems)
      .set({
        sortOrder: sql`(case ${gearItems.id} ${sql.join(positions, sql` `)} end)`,
        // The column's $onUpdate would stamp it; keep the value so editors with the item open are not made stale.
        updatedAt: sql`${gearItems.updatedAt}`,
      })
      .where(sql`${gearItems.id} in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`),
  ];
  try {
    await db.batch(statements as PgBatch);
  } catch (error) {
    if (pgCode(error) === DIVISION_BY_ZERO) throw new AdminGearError('STALE_GEAR', STALE_GEAR_MESSAGE);
    throw error;
  }
  return listAdminGear();
}
