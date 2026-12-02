import { describe, expect, it } from 'vitest';
import {
  buildStaffEmail,
  buildTravellerEmail,
  type BookingEmailInput,
  type BookingEmailSettings,
} from './booking.js';

const HOSTILE = '<script>alert(1)</script>"><img src=x onerror=1>';
const HOSTILE_ESCAPED = '&lt;script&gt;alert(1)&lt;/script&gt;&quot;&gt;&lt;img src=x onerror=1&gt;';

const settings: BookingEmailSettings = {
  notifyEmails: ['ops@cirrus.test', 'owner@cirrus.test'],
  adminUrl: 'https://admin.cirrus.test/',
};

const inbound: BookingEmailInput = {
  code: 'BK-ABCD2345',
  direction: 'inbound',
  tourSlug: 'gobi-desert-odyssey',
  departureId: '6f1c2a54-3b0e-4d57-9a53-0d1f1f0b7c11',
  dateFrom: '2099-07-01',
  dateTo: '2099-07-10',
  datesFlexible: false,
  adults: 2,
  children: 1,
  interests: ['Horse riding', 'Photography'],
  dietary: ['Vegetarian', 'Other'],
  dietaryOther: 'No shellfish',
  notes: 'We love horses.',
  gift: false,
  contact: { name: 'Test Traveller', email: 'traveller@example.com', phone: '+976 9911 2233' },
  preferredChannel: 'whatsapp',
  gear: [
    { id: 'headlamp', quantity: 2 },
    { id: 'tent', quantity: 1 },
  ],
};

const outbound: BookingEmailInput = {
  ...inbound,
  direction: 'outbound',
  destination: 'Kyrgyzstan',
  tourSlug: undefined,
  departureId: undefined,
  dateFrom: undefined,
  dateTo: undefined,
  datesFlexible: true,
  adults: 1,
  children: 0,
  interests: [],
  dietary: ['None'],
  dietaryOther: undefined,
  notes: '',
  contact: { name: 'Ana', email: 'ana@example.com' },
  preferredChannel: 'email',
  gear: [],
};

describe('buildTravellerEmail', () => {
  it('inbound request with a tour: text snapshot', () => {
    const email = buildTravellerEmail(inbound, settings);

    expect(email.to).toBe('traveller@example.com');
    expect(email.replyTo).toBe('ops@cirrus.test');
    expect(email.subject).toBe("We've received your trip request BK-ABCD2345");
    expect(email.text).toMatchInlineSnapshot(`
      "Hi Test Traveller,

      Thanks for planning a journey with Cirrus Tours.
      We've received your trip request. Your reference is BK-ABCD2345.

      Journey: gobi-desert-odyssey
      Dates: 2099-07-01 to 2099-07-10
      Travellers: 3 total (2 adults, 1 child)
      Interests: Horse riding, Photography
      Dietary needs / allergies: Vegetarian, Other: No shellfish
      Gear wish-list: headlamp × 2, tent × 1
      Notes: We love horses.

      What happens next
      Our travel team will review your request and contact you through your preferred channel soon.

      Cirrus Tours · Ulaanbaatar, Mongolia"
    `);
  });

  it('outbound request: text snapshot', () => {
    expect(buildTravellerEmail(outbound, settings).text).toMatchInlineSnapshot(`
      "Hi Ana,

      Thanks for planning a journey with Cirrus Tours.
      We've received your trip request. Your reference is BK-ABCD2345.

      Journey: Kyrgyzstan
      Dates: Flexible
      Travellers: 1 total (1 adult, 0 children)
      Interests: None selected
      Dietary needs / allergies: None
      Gear wish-list: None requested

      What happens next
      Our travel team will review your request and contact you through your preferred channel soon.

      Cirrus Tours · Ulaanbaatar, Mongolia"
    `);
  });

  it('gift request: text snapshot', () => {
    expect(buildTravellerEmail({ ...inbound, gift: true }, settings).text).toMatchInlineSnapshot(`
      "Hi Test Traveller,

      Thanks for planning a gift journey with Cirrus Tours.
      We've received your trip request. Your reference is BK-ABCD2345.

      Journey: gobi-desert-odyssey
      Dates: 2099-07-01 to 2099-07-10
      Travellers: 3 total (2 adults, 1 child)
      Interests: Horse riding, Photography
      Dietary needs / allergies: Vegetarian, Other: No shellfish
      Gear wish-list: headlamp × 2, tent × 1
      Notes: We love horses.

      What happens next
      Our travel team will review your request and contact you through your preferred channel soon.

      Cirrus Tours · Ulaanbaatar, Mongolia"
    `);
  });

  it('HTML contains the trip summary and what happens next', () => {
    const { html } = buildTravellerEmail(inbound, settings);

    expect(html).toContain('Hi Test Traveller,');
    expect(html).toContain('<strong>Journey:</strong> gobi-desert-odyssey');
    expect(html).toContain('<strong>Dates:</strong> 2099-07-01 to 2099-07-10');
    expect(html).toContain('<strong>Travellers:</strong> 3 total (2 adults, 1 child)');
    expect(html).toContain('<strong>Interests:</strong> Horse riding, Photography');
    expect(html).toContain('<strong>Dietary needs / allergies:</strong> Vegetarian, Other: No shellfish');
    expect(html).toContain('<strong>Gear wish-list:</strong> headlamp × 2, tent × 1');
    expect(html).toContain('<strong>Notes:</strong> We love horses.');
    expect(html).toContain('<strong>What happens next</strong>');
  });

  it('leaves replyTo out when no staff address is configured', () => {
    const email = buildTravellerEmail(inbound, { ...settings, notifyEmails: [] });

    expect(email).not.toHaveProperty('replyTo');
  });

  it('escapes hostile customer values in HTML while keeping plain text raw', () => {
    const email = buildTravellerEmail(
      {
        ...inbound,
        contact: { ...inbound.contact, name: HOSTILE },
        interests: [HOSTILE],
        dietaryOther: HOSTILE,
        notes: HOSTILE,
        gear: [{ id: HOSTILE, quantity: 1 }],
      },
      settings,
    );

    expect(email.html).not.toContain(HOSTILE);
    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<img');
    expect(email.html).toContain(HOSTILE_ESCAPED);
    expect(email.text).toContain(HOSTILE);
  });
});

describe('buildStaffEmail', () => {
  it('goes to every notify address with journey and traveller count in the subject', () => {
    const email = buildStaffEmail(inbound, settings)!;

    expect(email.to).toEqual(['ops@cirrus.test', 'owner@cirrus.test']);
    expect(email.subject).toBe('New trip request BK-ABCD2345 · gobi-desert-odyssey · 3 travellers');
    expect(email.html).toContain('traveller@example.com');
    expect(email.html).toContain('+976 9911 2233');
    expect(email.html).toContain('whatsapp');
  });

  it('links to the booking in the admin', () => {
    const email = buildStaffEmail(inbound, settings)!;

    expect(email.html).toContain('href="https://admin.cirrus.test/bookings?code=BK-ABCD2345"');
    expect(email.text).toContain('Open in the admin: https://admin.cirrus.test/bookings?code=BK-ABCD2345');
  });

  it('omits the admin link when adminUrl is blank but still shows the code', () => {
    const email = buildStaffEmail(inbound, { ...settings, adminUrl: '  ' })!;

    expect(email.html).not.toContain('href=');
    expect(email.text).not.toContain('Open in the admin');
    expect(email.html).toContain('BK-ABCD2345');
  });

  it('returns nothing when notifyEmails is empty', () => {
    expect(buildStaffEmail(inbound, { ...settings, notifyEmails: [] })).toBeUndefined();
  });

  it('escapes hostile customer values in HTML', () => {
    const email = buildStaffEmail(
      {
        ...inbound,
        contact: { name: HOSTILE, email: HOSTILE, phone: HOSTILE },
        destination: HOSTILE,
        interests: [HOSTILE],
        dietaryOther: HOSTILE,
        notes: HOSTILE,
      },
      settings,
    )!;

    expect(email.html).not.toContain(HOSTILE);
    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<img');
    expect(email.html).toContain(HOSTILE_ESCAPED);
  });
});
