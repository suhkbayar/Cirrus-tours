import type { SiteSettings } from '@cirrus/db/types';
import { describe, expect, it } from 'vitest';
import { buildPatch, fieldErrors, parseEmailList, toForm } from './settings-form';

const empty: SiteSettings = {
  inquiryEmail: '',
  whatsappNumber: '',
  messengerPage: '',
  notifyEmails: [],
  bankTransferDetails: '',
  adminUrl: '',
  siteUrl: '',
};

describe('parseEmailList', () => {
  it('splits on new lines, commas and semicolons, trims, and drops empties', () => {
    expect(parseEmailList('a@example.com\n b@example.com ,c@example.com;;\n\n')).toEqual([
      'a@example.com',
      'b@example.com',
      'c@example.com',
    ]);
  });

  it('returns an empty list for blank text', () => {
    expect(parseEmailList('  \n ')).toEqual([]);
  });
});

describe('toForm', () => {
  it('puts the notification emails one per line', () => {
    expect(toForm({ ...empty, notifyEmails: ['a@example.com', 'b@example.com'] }).notifyEmails).toBe(
      'a@example.com\nb@example.com',
    );
    expect(toForm(empty).notifyEmails).toBe('');
  });
});

describe('buildPatch', () => {
  it('is empty when nothing changed, so an unset notifyEmails is never sent', () => {
    const form = toForm(empty);
    expect(buildPatch(form, { ...form })).toEqual({});
  });

  it('sends only the keys that changed, trimmed', () => {
    const initial = toForm({ ...empty, inquiryEmail: 'old@example.com', messengerPage: 'page' });
    const patch = buildPatch(initial, { ...initial, inquiryEmail: '  new@example.com ', siteUrl: 'https://example.com' });
    expect(patch).toEqual({ inquiryEmail: 'new@example.com', siteUrl: 'https://example.com' });
  });

  it('sends an empty string to clear a value', () => {
    const initial = toForm({ ...empty, messengerPage: 'page' });
    expect(buildPatch(initial, { ...initial, messengerPage: '' })).toEqual({ messengerPage: '' });
  });

  it('strips phone separators but leaves letters for the server to reject', () => {
    const initial = toForm(empty);
    expect(buildPatch(initial, { ...initial, whatsappNumber: '+976 9911-2233' })).toEqual({ whatsappNumber: '97699112233' });
    expect(buildPatch(initial, { ...initial, whatsappNumber: '9911 abcd' })).toEqual({ whatsappNumber: '9911abcd' });
  });

  it('sends the notification list as an array when it changed', () => {
    const initial = toForm({ ...empty, notifyEmails: ['a@example.com'] });
    expect(buildPatch(initial, { ...initial, notifyEmails: 'a@example.com, b@example.com' })).toEqual({
      notifyEmails: ['a@example.com', 'b@example.com'],
    });
  });

  it('does not treat re-formatting the list as a change', () => {
    const initial = toForm({ ...empty, notifyEmails: ['a@example.com', 'b@example.com'] });
    expect(buildPatch(initial, { ...initial, notifyEmails: 'a@example.com,\n b@example.com\n' })).toEqual({});
  });

  it('sends an emptied list as [] so the server can explain that one address is required', () => {
    const initial = toForm({ ...empty, notifyEmails: ['a@example.com'] });
    expect(buildPatch(initial, { ...initial, notifyEmails: ' ' })).toEqual({ notifyEmails: [] });
  });
});

describe('fieldErrors', () => {
  it('maps dotted paths to the setting they belong to, keeping the first message', () => {
    expect(
      fieldErrors({ inquiryEmail: 'Enter a valid email address.', 'notifyEmails.1': 'Bad', 'notifyEmails.2': 'Worse' }),
    ).toEqual({ inquiryEmail: 'Enter a valid email address.', notifyEmails: 'Bad' });
  });

  it('ignores paths that are not a setting, and undefined fields', () => {
    expect(fieldErrors({ '(root)': 'Send at least one setting.', toString: 'x' })).toEqual({});
    expect(fieldErrors(undefined)).toEqual({});
  });
});
