import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from './client.js';
import { siteSettings } from './schema/settings.js';
import {
  PUBLIC_SETTING_KEYS,
  SETTING_KEYS,
  type PublicSettings,
  type SettingKey,
  type SettingsPatch,
  type SiteSettings,
} from './types.js';

/*
 * Site settings
 * -------------
 * One row per key in `site_settings`; a missing row means the default. Every string setting accepts the
 * empty string, which means "not set": the admin can clear a field, and the web then falls back to its
 * build-time VITE_* value. `notifyEmails` is a list, so "not set" is the empty list, which is only the
 * default and cannot be written (1 to 5 addresses once set).
 */

const emailAddress = z
  .string()
  .trim()
  .max(254)
  .refine((value) => value === '' || z.email().safeParse(value).success, 'Enter a valid email address.');

const httpUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) => value === '' || z.url({ protocol: /^https?$/ }).safeParse(value).success,
    'Enter a full web address starting with http:// or https://.',
  );

/** One zod schema per key. These are the single source of truth for what the API accepts and stores. */
export const settingSchemas = {
  inquiryEmail: emailAddress,
  whatsappNumber: z
    .string()
    .trim()
    .refine((value) => value === '' || /^\d{8,15}$/.test(value), 'Use 8 to 15 digits, with no plus sign or spaces.'),
  messengerPage: z.string().trim().max(100, 'Use at most 100 characters.'),
  notifyEmails: z
    .array(z.string().trim().max(254).pipe(z.email('Enter a valid email address.')))
    .min(1, 'Enter at least one email address.')
    .max(5, 'Use at most 5 email addresses.'),
  bankTransferDetails: z.string().trim().max(1000, 'Use at most 1000 characters.'),
  adminUrl: httpUrl,
  siteUrl: httpUrl,
} satisfies Record<SettingKey, z.ZodType>;

/** A partial update. Unknown keys are rejected, and at least one key is required. */
export const settingsUpdateSchema = z
  .strictObject(settingSchemas)
  .partial()
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: 'Send at least one setting.',
  });

export const DEFAULT_SETTINGS: SiteSettings = {
  inquiryEmail: '',
  whatsappNumber: '',
  messengerPage: '',
  notifyEmails: [],
  bankTransferDetails: '',
  adminUrl: '',
  siteUrl: '',
};

/**
 * Builds the full settings object from stored rows. A missing row, an unknown key, or a stored value that no
 * longer passes its schema (for example after the rules tightened) gives the default for that key.
 */
export function resolveSettings(rows: ReadonlyArray<{ key: string; value: unknown }>): SiteSettings {
  const resolved: Record<string, unknown> = { ...DEFAULT_SETTINGS, notifyEmails: [] };
  for (const { key, value } of rows) {
    if (!isSettingKey(key)) continue;
    const parsed = settingSchemas[key].safeParse(value);
    if (parsed.success) resolved[key] = parsed.data;
  }
  return resolved as SiteSettings;
}

/** The public subset: exactly the PUBLIC_SETTING_KEYS, built by picking, so a new private key can never leak. */
export function toPublicSettings(all: SiteSettings): PublicSettings {
  const result: Record<string, unknown> = {};
  for (const key of PUBLIC_SETTING_KEYS) result[key] = all[key];
  return result as PublicSettings;
}

function isSettingKey(key: string): key is SettingKey {
  return (SETTING_KEYS as readonly string[]).includes(key);
}

function parseStoredJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** All settings, defaults filled in. */
export async function getSettings(): Promise<SiteSettings> {
  // Read jsonb as text and parse it here. Drizzle's own jsonb mapping would turn the stored JSON string "123"
  // into the number 123, which would then fail the whatsappNumber schema.
  const rows = await getDb()
    .select({ key: siteSettings.key, raw: sql<string>`${siteSettings.value}::text` })
    .from(siteSettings);
  return resolveSettings(rows.map((row) => ({ key: row.key, value: parseStoredJson(row.raw) })));
}

/** Only the settings the public web site may see. */
export async function getPublicSettings(): Promise<PublicSettings> {
  return toPublicSettings(await getSettings());
}

/**
 * Validates and writes the keys present in `patch`, then returns all settings. One INSERT ... ON CONFLICT
 * statement, so either every key is written or none is. Throws a ZodError on an invalid or unknown key.
 */
export async function updateSettings(patch: SettingsPatch, userId: string | null): Promise<SiteSettings> {
  const parsed: Record<string, unknown> = settingsUpdateSchema.parse(patch);
  const rows = Object.entries(parsed)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => ({ key, value, updatedBy: userId }));

  await getDb()
    .insert(siteSettings)
    .values(rows)
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: {
        value: sql`excluded.value`,
        updatedAt: sql`now()`,
        updatedBy: sql`excluded.updated_by`,
      },
    });
  return getSettings();
}
