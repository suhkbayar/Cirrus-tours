import { SETTING_KEYS, type SettingKey, type SettingsPatch, type SiteSettings } from '@cirrus/db/types';

/** The form holds text for every field. The notification emails are one textarea, one address per line. */
export type SettingsForm = Record<Exclude<SettingKey, 'notifyEmails'>, string> & { notifyEmails: string };

/** Splits a textarea into addresses: one per line, or separated by commas or semicolons. Empty entries are dropped. */
export function parseEmailList(text: string): string[] {
  return text
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function toForm(settings: SiteSettings): SettingsForm {
  return { ...settings, notifyEmails: settings.notifyEmails.join('\n') };
}

/** Phone numbers are often typed as "+976 9911-2233". Strip the separators; letters are left for the server to reject. */
function cleanWhatsapp(value: string): string {
  return value.replace(/[\s+().-]/g, '');
}

/**
 * The keys that changed since `initial`, ready for PUT. Unchanged keys are left out, so a key that cannot be
 * sent (the notification list when it was never set) is never sent as an invalid empty list.
 */
export function buildPatch(initial: SettingsForm, current: SettingsForm): SettingsPatch {
  const patch: SettingsPatch = {};

  for (const key of ['inquiryEmail', 'messengerPage', 'bankTransferDetails', 'adminUrl', 'siteUrl'] as const) {
    if (current[key].trim() !== initial[key].trim()) patch[key] = current[key].trim();
  }

  const whatsapp = cleanWhatsapp(current.whatsappNumber);
  if (whatsapp !== cleanWhatsapp(initial.whatsappNumber)) patch.whatsappNumber = whatsapp;

  const before = parseEmailList(initial.notifyEmails);
  const after = parseEmailList(current.notifyEmails);
  if (before.join('\n') !== after.join('\n')) patch.notifyEmails = after;

  return patch;
}

/**
 * Maps the API's `fields` (dotted path to message, for example `notifyEmails.1`) to one message per form field.
 * Paths that are not a setting, such as `(root)`, are left out: the caller shows the error's own message.
 */
export function fieldErrors(fields: Record<string, string> | undefined): Partial<Record<SettingKey, string>> {
  const result: Partial<Record<SettingKey, string>> = {};
  for (const [path, message] of Object.entries(fields ?? {})) {
    const key = path.split('.')[0];
    if ((SETTING_KEYS as readonly string[]).includes(key)) result[key as SettingKey] ??= message;
  }
  return result;
}
