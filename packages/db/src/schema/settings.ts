import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Site settings, one row per key. `key` is one of SETTING_KEYS (see types.ts); `value` is the JSON value
 * validated by the per-key zod schema in settings.ts. A missing row means "use the default".
 */
export const siteSettings = pgTable('site_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  /** The admin user id that last changed the row. Plain text, not a foreign key, so deleting a user keeps history. */
  updatedBy: text('updated_by'),
});

export type SiteSettingRow = typeof siteSettings.$inferSelect;
