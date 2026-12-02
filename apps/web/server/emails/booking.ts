import type { BookingRequest, SiteSettings } from '@cirrus/db/types';
import { escapeHtml, renderLayout } from '@cirrus/email';
import {
  adminLink,
  EMAIL_FOOTER,
  labelledHtml,
  multilineHtml,
  paragraphHtml,
  type OutgoingEmail,
} from './order.js';

/** The validated trip request plus the reference returned by `createBooking`. */
export type BookingEmailInput = BookingRequest & { code: string };

export type BookingEmailSettings = Pick<SiteSettings, 'notifyEmails' | 'adminUrl'>;

function journey(input: BookingEmailInput): string {
  if (input.direction === 'outbound') return input.destination ?? 'Trip abroad';
  return input.tourSlug ?? 'Custom Mongolia trip';
}

function dates(input: BookingEmailInput): string {
  if (!input.dateFrom) return 'Flexible';
  const range = input.dateTo && input.dateTo !== input.dateFrom ? `${input.dateFrom} to ${input.dateTo}` : input.dateFrom;
  return input.datesFlexible ? `${range} (flexible)` : range;
}

function travellers(input: BookingEmailInput): string {
  const total = input.adults + input.children;
  const adults = `${input.adults} ${input.adults === 1 ? 'adult' : 'adults'}`;
  const children = `${input.children} ${input.children === 1 ? 'child' : 'children'}`;
  return `${total} total (${adults}, ${children})`;
}

function interests(input: BookingEmailInput): string {
  return input.interests.length > 0 ? input.interests.join(', ') : 'None selected';
}

function dietary(input: BookingEmailInput): string {
  const labels = input.dietary.filter((option) => option !== 'Other');
  const other = input.dietary.includes('Other') ? input.dietaryOther?.trim() : undefined;
  const all = other ? [...labels, `Other: ${other}`] : labels;
  return all.length > 0 ? all.join(', ') : 'Not given';
}

function gear(input: BookingEmailInput): string {
  return input.gear.length > 0
    ? input.gear.map((line) => `${line.id} × ${line.quantity}`).join(', ')
    : 'None requested';
}

function summaryHtml(input: BookingEmailInput): string {
  const notes = input.notes.trim();
  return (
    labelledHtml('Journey', escapeHtml(journey(input))) +
    labelledHtml('Dates', escapeHtml(dates(input))) +
    labelledHtml('Travellers', escapeHtml(travellers(input))) +
    labelledHtml('Interests', escapeHtml(interests(input))) +
    labelledHtml('Dietary needs / allergies', escapeHtml(dietary(input))) +
    labelledHtml('Gear wish-list', escapeHtml(gear(input))) +
    (notes ? labelledHtml('Notes', multilineHtml(notes)) : '')
  );
}

function summaryText(input: BookingEmailInput): string[] {
  const notes = input.notes.trim();
  return [
    `Journey: ${journey(input)}`,
    `Dates: ${dates(input)}`,
    `Travellers: ${travellers(input)}`,
    `Interests: ${interests(input)}`,
    `Dietary needs / allergies: ${dietary(input)}`,
    `Gear wish-list: ${gear(input)}`,
    ...(notes ? [`Notes: ${notes}`] : []),
  ];
}

/** The acknowledgement sent to the traveller after the request is stored. */
export function buildTravellerEmail(input: BookingEmailInput, settings: BookingEmailSettings): OutgoingEmail {
  const giftThanks = input.gift
    ? 'Thanks for planning a gift journey with Cirrus Tours.'
    : 'Thanks for planning a journey with Cirrus Tours.';
  const next = "Our travel team will review your request and contact you through your preferred channel soon.";

  const bodyHtml =
    paragraphHtml(`Hi ${escapeHtml(input.contact.name)},`) +
    paragraphHtml(giftThanks) +
    paragraphHtml(`We've received your trip request. Your reference is <strong>${escapeHtml(input.code)}</strong>.`) +
    summaryHtml(input) +
    paragraphHtml(`<strong>What happens next</strong><br>${next}`);

  const text = [
    `Hi ${input.contact.name},`,
    '',
    giftThanks,
    `We've received your trip request. Your reference is ${input.code}.`,
    '',
    ...summaryText(input),
    '',
    'What happens next',
    next,
    '',
    EMAIL_FOOTER,
  ].join('\n');

  return {
    to: input.contact.email,
    subject: `We've received your trip request ${input.code}`,
    html: renderLayout({
      preheader: `We received your trip request ${input.code}.`,
      heading: `Trip request ${input.code}`,
      bodyHtml,
      footerText: EMAIL_FOOTER,
    }),
    text,
    ...(settings.notifyEmails[0] ? { replyTo: settings.notifyEmails[0] } : {}),
  };
}

/** The notification sent to every configured staff address. */
export function buildStaffEmail(input: BookingEmailInput, settings: BookingEmailSettings): OutgoingEmail | undefined {
  if (settings.notifyEmails.length === 0) return undefined;

  const link = adminLink(settings.adminUrl, 'bookings', input.code);
  const total = input.adults + input.children;
  const phone = input.contact.phone;

  const bodyHtml =
    paragraphHtml(`A new trip request, <strong>${escapeHtml(input.code)}</strong>, has been received.`) +
    labelledHtml('Traveller', escapeHtml(input.contact.name)) +
    labelledHtml('Email', escapeHtml(input.contact.email)) +
    (phone ? labelledHtml('Phone', escapeHtml(phone)) : '') +
    labelledHtml('Preferred contact', escapeHtml(input.preferredChannel)) +
    summaryHtml(input) +
    (link
      ? paragraphHtml(
          `<a href="${escapeHtml(link)}" style="color:#1f6fb2;font-weight:bold;">Open ${escapeHtml(input.code)} in the admin</a>`,
        )
      : '');

  const text = [
    `A new trip request, ${input.code}, has been received.`,
    '',
    `Traveller: ${input.contact.name}`,
    `Email: ${input.contact.email}`,
    ...(phone ? [`Phone: ${phone}`] : []),
    `Preferred contact: ${input.preferredChannel}`,
    '',
    ...summaryText(input),
    ...(link ? ['', `Open in the admin: ${link}`] : []),
    '',
    EMAIL_FOOTER,
  ].join('\n');

  return {
    to: settings.notifyEmails,
    subject: `New trip request ${input.code} · ${journey(input)} · ${total} travellers`,
    html: renderLayout({
      preheader: `New trip request ${input.code}.`,
      heading: `New trip request ${input.code}`,
      bodyHtml,
      footerText: EMAIL_FOOTER,
    }),
    text,
  };
}
