import { inArray, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getDb } from './client.js';
import { siteSettings } from './schema/settings.js';
import {
  DEFAULT_SETTINGS,
  getPublicSettings,
  getSettings,
  resolveSettings,
  settingSchemas,
  settingsUpdateSchema,
  toPublicSettings,
  updateSettings,
} from './settings.js';
import { describeDb } from './test/db.js';
import { PUBLIC_SETTING_KEYS, SETTING_KEYS, type SiteSettings } from './types.js';

const PRIVATE_KEYS = ['notifyEmails', 'bankTransferDetails', 'adminUrl', 'siteUrl'] as const;

const fullSettings: SiteSettings = {
  inquiryEmail: 'hello@example.com',
  whatsappNumber: '97699112233',
  messengerPage: 'cirrus.tours',
  notifyEmails: ['ops@example.com', 'owner@example.com'],
  bankTransferDetails: 'Bank: Test Bank\nIBAN: XX00 0000 0000',
  adminUrl: 'https://admin.example.com',
  siteUrl: 'https://www.example.com',
};

describe('setting keys', () => {
  it('has one schema and one default per key', () => {
    expect(Object.keys(settingSchemas).sort()).toEqual([...SETTING_KEYS].sort());
    expect(Object.keys(DEFAULT_SETTINGS).sort()).toEqual([...SETTING_KEYS].sort());
  });

  it('marks exactly the three contact keys as public', () => {
    expect([...PUBLIC_SETTING_KEYS]).toEqual(['inquiryEmail', 'whatsappNumber', 'messengerPage']);
  });
});

describe('inquiryEmail', () => {
  it('accepts an email, trims it, and accepts empty', () => {
    expect(settingSchemas.inquiryEmail.parse('  hello@example.com ')).toBe('hello@example.com');
    expect(settingSchemas.inquiryEmail.parse('')).toBe('');
  });

  it.each(['not-an-email', 'a@', '@example.com', 'a b@example.com'])('rejects %j', (value) => {
    expect(settingSchemas.inquiryEmail.safeParse(value).success).toBe(false);
  });

  it('rejects an address over 254 characters', () => {
    expect(settingSchemas.inquiryEmail.safeParse(`${'a'.repeat(250)}@example.com`).success).toBe(false);
  });
});

describe('whatsappNumber', () => {
  it.each(['12345678', '97699112233', '123456789012345', ''])('accepts %j', (value) => {
    expect(settingSchemas.whatsappNumber.parse(value)).toBe(value);
  });

  it.each(['1234567', '1234567890123456', '+97699112233', '9769 9112233', 'abcdefgh', '1234567a'])(
    'rejects %j',
    (value) => {
      expect(settingSchemas.whatsappNumber.safeParse(value).success).toBe(false);
    },
  );

  it('rejects a number, not only a bad string', () => {
    expect(settingSchemas.whatsappNumber.safeParse(97699112233).success).toBe(false);
  });
});

describe('messengerPage', () => {
  it('trims, accepts empty, and accepts 100 characters', () => {
    expect(settingSchemas.messengerPage.parse('  cirrus.tours ')).toBe('cirrus.tours');
    expect(settingSchemas.messengerPage.parse('')).toBe('');
    expect(settingSchemas.messengerPage.safeParse('a'.repeat(100)).success).toBe(true);
  });

  it('rejects 101 characters and non-strings', () => {
    expect(settingSchemas.messengerPage.safeParse('a'.repeat(101)).success).toBe(false);
    expect(settingSchemas.messengerPage.safeParse(5).success).toBe(false);
  });
});

describe('notifyEmails', () => {
  it('accepts 1 to 5 addresses and trims them', () => {
    expect(settingSchemas.notifyEmails.parse([' a@example.com '])).toEqual(['a@example.com']);
    const five = ['a', 'b', 'c', 'd', 'e'].map((name) => `${name}@example.com`);
    expect(settingSchemas.notifyEmails.parse(five)).toEqual(five);
  });

  it('rejects an empty list, more than 5, a bad address, and a non-array', () => {
    expect(settingSchemas.notifyEmails.safeParse([]).success).toBe(false);
    const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => `${name}@example.com`);
    expect(settingSchemas.notifyEmails.safeParse(six).success).toBe(false);
    expect(settingSchemas.notifyEmails.safeParse(['a@example.com', 'nope']).success).toBe(false);
    expect(settingSchemas.notifyEmails.safeParse('a@example.com').success).toBe(false);
  });
});

describe('bankTransferDetails', () => {
  it('accepts multiline text up to 1000 characters and empty', () => {
    expect(settingSchemas.bankTransferDetails.parse('Line one\nLine two')).toBe('Line one\nLine two');
    expect(settingSchemas.bankTransferDetails.parse('')).toBe('');
    expect(settingSchemas.bankTransferDetails.safeParse('a'.repeat(1000)).success).toBe(true);
  });

  it('rejects more than 1000 characters', () => {
    expect(settingSchemas.bankTransferDetails.safeParse('a'.repeat(1001)).success).toBe(false);
  });
});

describe.each(['adminUrl', 'siteUrl'] as const)('%s', (key) => {
  it.each(['https://example.com', 'http://localhost:5173', 'https://example.com/path?x=1', ''])(
    'accepts %j',
    (value) => {
      expect(settingSchemas[key].parse(value)).toBe(value);
    },
  );

  it.each(['example.com', 'javascript:alert(1)', 'ftp://example.com', 'not a url', 'https://'])(
    'rejects %j',
    (value) => {
      expect(settingSchemas[key].safeParse(value).success).toBe(false);
    },
  );
});

describe('settingsUpdateSchema', () => {
  it('accepts a partial update', () => {
    expect(settingsUpdateSchema.parse({ whatsappNumber: '97699112233' })).toEqual({ whatsappNumber: '97699112233' });
  });

  it('accepts all seven keys', () => {
    expect(settingsUpdateSchema.parse(fullSettings)).toEqual(fullSettings);
  });

  it('rejects an empty object', () => {
    expect(settingsUpdateSchema.safeParse({}).success).toBe(false);
  });

  it('rejects an unknown key, even next to a valid one', () => {
    expect(settingsUpdateSchema.safeParse({ inquiryEmail: 'a@example.com', secret: 'x' }).success).toBe(false);
  });

  it('rejects null and an invalid value', () => {
    expect(settingsUpdateSchema.safeParse({ inquiryEmail: null }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ whatsappNumber: 'abc' }).success).toBe(false);
  });
});

describe('resolveSettings', () => {
  it('returns the defaults when nothing is stored', () => {
    expect(resolveSettings([])).toEqual(DEFAULT_SETTINGS);
  });

  it('does not share the default notifyEmails array between calls', () => {
    const first = resolveSettings([]);
    first.notifyEmails.push('x@example.com');
    expect(resolveSettings([]).notifyEmails).toEqual([]);
  });

  it('uses stored values and fills the rest with defaults', () => {
    const resolved = resolveSettings([{ key: 'whatsappNumber', value: '97699112233' }]);
    expect(resolved).toEqual({ ...DEFAULT_SETTINGS, whatsappNumber: '97699112233' });
  });

  it('falls back to the default for a stored value that no longer validates', () => {
    const resolved = resolveSettings([
      { key: 'whatsappNumber', value: 123 },
      { key: 'inquiryEmail', value: 'not-an-email' },
      { key: 'notifyEmails', value: [] },
      { key: 'messengerPage', value: 'cirrus.tours' },
    ]);
    expect(resolved.whatsappNumber).toBe('');
    expect(resolved.inquiryEmail).toBe('');
    expect(resolved.notifyEmails).toEqual([]);
    expect(resolved.messengerPage).toBe('cirrus.tours');
  });

  it('ignores unknown keys', () => {
    const resolved = resolveSettings([{ key: 'somethingElse', value: 'x' }]);
    expect(resolved).toEqual(DEFAULT_SETTINGS);
    expect(Object.keys(resolved)).not.toContain('somethingElse');
  });
});

describe('toPublicSettings', () => {
  it('returns exactly the three public keys, even when all seven are set', () => {
    const result = toPublicSettings(fullSettings);
    expect(Object.keys(result).sort()).toEqual([...PUBLIC_SETTING_KEYS].sort());
    expect(result).toEqual({
      inquiryEmail: 'hello@example.com',
      whatsappNumber: '97699112233',
      messengerPage: 'cirrus.tours',
    });
  });

  it('leaks no private key name or value', () => {
    const text = JSON.stringify(toPublicSettings(fullSettings));
    for (const key of PRIVATE_KEYS) expect(text).not.toContain(key);
    expect(text).not.toContain('ops@example.com');
    expect(text).not.toContain('IBAN');
    expect(text).not.toContain('admin.example.com');
    expect(text).not.toContain('www.example.com');
  });
});

// The real settings may already exist, so each test snapshots every key it can touch and restores it afterwards.
type Snapshot = { key: string; raw: string; updatedAt: string; updatedBy: string | null };

describeDb('settings (database)', () => {
  let snapshot: Snapshot[] = [];
  const keys = [...SETTING_KEYS];

  beforeEach(async () => {
    const result = await getDb().execute<{ key: string; raw: string; updated_at: string; updated_by: string | null }>(
      sql`select key, value::text as raw, updated_at::text as updated_at, updated_by from site_settings where key in (${sql.join(
        keys.map((key) => sql`${key}`),
        sql`, `,
      )})`,
    );
    snapshot = result.rows.map((row) => ({
      key: row.key,
      raw: row.raw,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
    }));
  });

  afterEach(async () => {
    const db = getDb();
    await db.delete(siteSettings).where(inArray(siteSettings.key, keys));
    for (const row of snapshot) {
      await db.execute(
        sql`insert into site_settings (key, value, updated_at, updated_by) values (${row.key}, ${row.raw}::jsonb, ${row.updatedAt}::timestamptz, ${row.updatedBy})`,
      );
    }
  });

  async function readRow(key: string) {
    const result = await getDb().execute<{ raw: string; updated_by: string | null; updated_at: string }>(
      sql`select value::text as raw, updated_by, updated_at::text as updated_at from site_settings where key = ${key}`,
    );
    return result.rows[0];
  }

  it('round-trips an update through getSettings and records updated_by', async () => {
    const saved = await updateSettings(fullSettings, 'user-test-1');

    expect(saved).toEqual(fullSettings);
    expect(await getSettings()).toEqual(fullSettings);
    expect((await readRow('whatsappNumber'))?.updated_by).toBe('user-test-1');
    expect(JSON.parse((await readRow('whatsappNumber'))!.raw)).toBe('97699112233');
  });

  it('keeps digit-only strings as strings, including leading zeros', async () => {
    await updateSettings({ whatsappNumber: '12345678' }, null);
    expect((await getSettings()).whatsappNumber).toBe('12345678');

    await updateSettings({ whatsappNumber: '0012345678' }, null);
    expect((await getSettings()).whatsappNumber).toBe('0012345678');
  });

  it('writes only the keys in the patch', async () => {
    await updateSettings({ inquiryEmail: 'one@example.com', messengerPage: 'page-one' }, 'user-a');
    await updateSettings({ messengerPage: 'page-two' }, 'user-b');

    const settings = await getSettings();
    expect(settings.inquiryEmail).toBe('one@example.com');
    expect(settings.messengerPage).toBe('page-two');
    expect((await readRow('inquiryEmail'))?.updated_by).toBe('user-a');
    expect((await readRow('messengerPage'))?.updated_by).toBe('user-b');
  });

  it('an empty string clears a value back to "not set"', async () => {
    await updateSettings({ messengerPage: 'page-one' }, 'user-a');
    await updateSettings({ messengerPage: '' }, 'user-a');
    expect((await getSettings()).messengerPage).toBe('');
  });

  it('writes nothing when one value in the patch is invalid', async () => {
    await updateSettings({ inquiryEmail: 'before@example.com' }, 'user-a');

    await expect(updateSettings({ inquiryEmail: 'after@example.com', whatsappNumber: 'abc' }, 'user-a')).rejects.toThrow();
    expect((await getSettings()).inquiryEmail).toBe('before@example.com');
  });

  it('getPublicSettings has only the public keys after private keys are written', async () => {
    await updateSettings(fullSettings, 'user-test-1');

    const publicSettings = await getPublicSettings();
    expect(Object.keys(publicSettings).sort()).toEqual([...PUBLIC_SETTING_KEYS].sort());
    const text = JSON.stringify(publicSettings);
    for (const key of PRIVATE_KEYS) expect(text).not.toContain(key);
    expect(text).not.toContain('IBAN');
    expect(text).not.toContain('ops@example.com');
  });
});
