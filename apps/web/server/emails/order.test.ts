import { describe, expect, it } from 'vitest';
import {
  adminLink,
  buildCustomerEmail,
  buildStaffEmail,
  formatUsd,
  multilineHtml,
  type OrderEmailInput,
  type OrderEmailSettings,
} from './order.js';

const HOSTILE = '<script>alert(1)</script>"><img src=x onerror=1>';
const HOSTILE_ESCAPED = '&lt;script&gt;alert(1)&lt;/script&gt;&quot;&gt;&lt;img src=x onerror=1&gt;';

const settings: OrderEmailSettings = {
  notifyEmails: ['ops@cirrus.test', 'owner@cirrus.test'],
  bankTransferDetails: 'Khan Bank\nAccount 5000 1234\nCirrus Tours LLC',
  adminUrl: 'https://admin.cirrus.test/',
};

const pickupOrder: OrderEmailInput = {
  code: 'CT-ABCD2345',
  contact: { name: 'Test Customer', email: 'customer@example.com', phone: '+976 9911 2233' },
  delivery: { method: 'pickup' },
  payment: 'card',
  notes: 'Please call first.',
  lines: [
    { name: 'Headlamp', unitPriceCents: 500, quantity: 2 },
    { name: 'Tent', unitPriceCents: 1250, quantity: 1 },
  ],
  totalCents: 2250,
};

const hotelOrder: OrderEmailInput = {
  ...pickupOrder,
  delivery: { method: 'hotel', address: 'Hotel Mongolia, room 12', date: '2099-06-15' },
  payment: 'bank',
  notes: '',
};

describe('formatting helpers', () => {
  it('formats cents as US dollars', () => {
    expect(formatUsd(0)).toBe('$0.00');
    expect(formatUsd(1250)).toBe('$12.50');
    expect(formatUsd(123456)).toBe('$1,234.56');
  });

  it('escapes text and turns line breaks into <br>', () => {
    expect(multilineHtml(' a <b>\r\nc\nd ')).toBe('a &lt;b&gt;<br>c<br>d');
  });

  it('builds the admin link, or nothing when adminUrl is empty', () => {
    expect(adminLink('https://admin.cirrus.test', 'orders', 'CT-ABCD2345')).toBe('https://admin.cirrus.test/orders?code=CT-ABCD2345');
    expect(adminLink(' https://admin.cirrus.test/// ', 'bookings', 'BK-X Y')).toBe('https://admin.cirrus.test/bookings?code=BK-X%20Y');
    expect(adminLink('', 'orders', 'CT-ABCD2345')).toBeUndefined();
    expect(adminLink('   ', 'orders', 'CT-ABCD2345')).toBeUndefined();
  });
});

describe('buildCustomerEmail', () => {
  it('card order with pickup: text snapshot', () => {
    const email = buildCustomerEmail(pickupOrder, settings);

    expect(email.to).toBe('customer@example.com');
    expect(email.subject).toBe('Your Cirrus Tours order CT-ABCD2345');
    expect(email.text).toMatchInlineSnapshot(`
      "Hi Test Customer,

      Thank you for your order. Your order code is CT-ABCD2345.

      - Headlamp: 2 x $5.00 = $10.00
      - Tent: 1 x $12.50 = $12.50
      Total: $22.50

      Delivery: pick up from the Cirrus Tours office in Ulaanbaatar
      Payment: Card
      Your notes: Please call first.

      We'll email you a secure payment link shortly.

      Cirrus Tours · Ulaanbaatar, Mongolia"
    `);
  });

  it('card order: HTML has the items, the total and the payment-link line, but no bank details', () => {
    const { html } = buildCustomerEmail(pickupOrder, settings);

    expect(html).toContain('Hi Test Customer,');
    expect(html).toContain('Headlamp');
    expect(html).toContain('2 × $5.00');
    expect(html).toContain('$10.00');
    expect(html).toContain('$12.50');
    expect(html).toContain('$22.50');
    expect(html).toContain('pick up from the Cirrus Tours office in Ulaanbaatar');
    expect(html).toContain("We'll email you a secure payment link shortly.");
    expect(html).toContain('Please call first.');
    expect(html).not.toContain('Khan Bank');
  });

  it('qpay order gets the same payment-link line', () => {
    const email = buildCustomerEmail({ ...pickupOrder, payment: 'qpay' }, settings);

    expect(email.html).toContain("We'll email you a secure payment link shortly.");
    expect(email.text).toContain("We'll email you a secure payment link shortly.");
  });

  it('bank order with hotel delivery: text snapshot', () => {
    const email = buildCustomerEmail(hotelOrder, settings);

    expect(email.text).toMatchInlineSnapshot(`
      "Hi Test Customer,

      Thank you for your order. Your order code is CT-ABCD2345.

      - Headlamp: 2 x $5.00 = $10.00
      - Tent: 1 x $12.50 = $12.50
      Total: $22.50

      Delivery: to your hotel, Hotel Mongolia, room 12, on 2099-06-15
      Payment: Bank transfer

      To pay by bank transfer, send the total to:
      Khan Bank
      Account 5000 1234
      Cirrus Tours LLC
      Use CT-ABCD2345 as the payment reference.

      Cirrus Tours · Ulaanbaatar, Mongolia"
    `);
  });

  it('bank order: HTML shows the transfer details with line breaks and the code as the reference', () => {
    const { html } = buildCustomerEmail(hotelOrder, settings);

    expect(html).toContain('Khan Bank<br>Account 5000 1234<br>Cirrus Tours LLC');
    expect(html).toContain('Use <strong>CT-ABCD2345</strong> as the payment reference.');
    expect(html).toContain('Hotel Mongolia, room 12');
    expect(html).toContain('2099-06-15');
    expect(html).not.toContain('secure payment link');
  });

  it('bank order without transfer details says they will follow', () => {
    const email = buildCustomerEmail(hotelOrder, { ...settings, bankTransferDetails: '  ' });

    expect(email.html).toContain("We'll email you the bank transfer details shortly.");
    expect(email.text).toContain("We'll email you the bank transfer details shortly.");
    expect(email.html).toContain('CT-ABCD2345');
  });

  it('leaves out the notes block when there are no notes', () => {
    const email = buildCustomerEmail({ ...pickupOrder, notes: '  ' }, settings);

    expect(email.html).not.toContain('Your notes');
    expect(email.text).not.toContain('Your notes');
  });

  it('escapes a hostile name, address, notes and bank details in the HTML', () => {
    const email = buildCustomerEmail(
      {
        ...hotelOrder,
        contact: { ...hotelOrder.contact, name: HOSTILE },
        delivery: { method: 'hotel', address: HOSTILE, date: '2099-06-15' },
        notes: HOSTILE,
        lines: [{ name: HOSTILE, unitPriceCents: 100, quantity: 1 }],
      },
      { ...settings, bankTransferDetails: HOSTILE },
    );

    expect(email.html).not.toContain(HOSTILE);
    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<img');
    expect(email.html).toContain(HOSTILE_ESCAPED);
    // The text version is plain text, so it keeps the raw value.
    expect(email.text).toContain(HOSTILE);
  });
});

describe('buildStaffEmail', () => {
  it('goes to every notify address with the total in the subject', () => {
    const email = buildStaffEmail(pickupOrder, settings)!;

    expect(email.to).toEqual(['ops@cirrus.test', 'owner@cirrus.test']);
    expect(email.subject).toBe('New order CT-ABCD2345 · $22.50');
  });

  it('pickup order: text snapshot', () => {
    expect(buildStaffEmail(pickupOrder, settings)!.text).toMatchInlineSnapshot(`
      "A new order, CT-ABCD2345, came in for $22.50.

      Customer: Test Customer
      Email: customer@example.com
      Phone: +976 9911 2233

      - Headlamp: 2 x $5.00 = $10.00
      - Tent: 1 x $12.50 = $12.50
      Total: $22.50

      Delivery: pick up from the office
      Payment: Card
      Notes: Please call first.

      Open in the admin: https://admin.cirrus.test/orders?code=CT-ABCD2345

      Cirrus Tours · Ulaanbaatar, Mongolia"
    `);
  });

  it('hotel order: text snapshot', () => {
    expect(buildStaffEmail(hotelOrder, settings)!.text).toMatchInlineSnapshot(`
      "A new order, CT-ABCD2345, came in for $22.50.

      Customer: Test Customer
      Email: customer@example.com
      Phone: +976 9911 2233

      - Headlamp: 2 x $5.00 = $10.00
      - Tent: 1 x $12.50 = $12.50
      Total: $22.50

      Delivery: hotel, Hotel Mongolia, room 12, on 2099-06-15
      Payment: Bank transfer

      Open in the admin: https://admin.cirrus.test/orders?code=CT-ABCD2345

      Cirrus Tours · Ulaanbaatar, Mongolia"
    `);
  });

  it('links to <adminUrl>/orders?code=CT-… without a doubled slash', () => {
    const email = buildStaffEmail(pickupOrder, settings)!;

    expect(email.html).toContain('href="https://admin.cirrus.test/orders?code=CT-ABCD2345"');
    expect(email.text).toContain('https://admin.cirrus.test/orders?code=CT-ABCD2345');
    expect(email.html).toContain('Customer');
    expect(email.html).toContain('customer@example.com');
    expect(email.html).toContain('+976 9911 2233');
  });

  it('omits the link when adminUrl is not set but still shows the code', () => {
    const email = buildStaffEmail(pickupOrder, { ...settings, adminUrl: '' })!;

    expect(email.html).not.toContain('href=');
    expect(email.text).not.toContain('Open in the admin');
    expect(email.html).toContain('CT-ABCD2345');
  });

  it('returns nothing when notifyEmails is empty', () => {
    expect(buildStaffEmail(pickupOrder, { ...settings, notifyEmails: [] })).toBeUndefined();
  });

  it('escapes a hostile name, email, phone, address and notes in the HTML', () => {
    const email = buildStaffEmail(
      {
        ...hotelOrder,
        contact: { name: HOSTILE, email: HOSTILE, phone: HOSTILE },
        delivery: { method: 'hotel', address: HOSTILE, date: '2099-06-15' },
        notes: HOSTILE,
        lines: [{ name: HOSTILE, unitPriceCents: 100, quantity: 1 }],
      },
      { ...settings, adminUrl: 'https://admin.cirrus.test/"><script>x</script>' },
    )!;

    expect(email.html).not.toContain(HOSTILE);
    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<img');
    expect(email.html).toContain(HOSTILE_ESCAPED);
  });
});
