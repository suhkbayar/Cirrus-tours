import type { OrderRequest, SiteSettings } from '@cirrus/db/types';
import { afterResponse, escapeHtml, renderLayout, sendEmail, type SendEmailOptions } from '@cirrus/email';

/**
 * Order emails, and the small helpers other transactional emails (T33 bookings) share.
 *
 * Rules every template here follows:
 * - Pure functions. No database, no network, no clock, no `process.env`.
 * - Every customer-supplied value goes through `escapeHtml` before it reaches `bodyHtml`.
 *   `renderLayout` escapes only its own options (preheader, heading, footerText), not `bodyHtml`.
 * - Each email has an HTML and a text version with the same content.
 * - Logs carry the order code only: never an address, a name, a body or an error message.
 */

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** `1250` -> `$12.50`. Server-side twin of the browser's `formatPrice`, which lives in `src/gear.ts`. */
export function formatUsd(cents: number): string {
  return usd.format(cents / 100);
}

/** Escapes plain text and turns line breaks into `<br>`. */
export function multilineHtml(text: string): string {
  return escapeHtml(text.trim()).replace(/\r\n|\r|\n/g, '<br>');
}

/**
 * `<adminUrl>/<path>?code=<code>`, or `undefined` when `adminUrl` is not set.
 * Trailing slashes on `adminUrl` are dropped and the code is URL-encoded.
 */
export function adminLink(adminUrl: string, path: 'orders' | 'bookings', code: string): string | undefined {
  const base = adminUrl.trim().replace(/\/+$/, '');
  if (!base) return undefined;
  return `${base}/${path}?code=${encodeURIComponent(code)}`;
}

export const EMAIL_FOOTER = 'Cirrus Tours · Ulaanbaatar, Mongolia';

const CELL = 'padding:8px 0;border-bottom:1px solid #e3e9ef;font-size:15px;line-height:22px;';

/** A paragraph of trusted HTML. */
export function paragraphHtml(html: string): string {
  return `<p style="margin:0 0 16px 0;">${html}</p>`;
}

/** A small bold label followed by trusted HTML. */
export function labelledHtml(label: string, html: string): string {
  return paragraphHtml(`<strong>${escapeHtml(label)}:</strong> ${html}`);
}

/** What an email needs to be sent. Same shape as `SendEmailOptions`. */
export type OutgoingEmail = SendEmailOptions;

export type OrderEmailInput = {
  /** `CT-XXXXXXXX`, from `createOrder`. */
  code: string;
  contact: OrderRequest['contact'];
  delivery: OrderRequest['delivery'];
  payment: OrderRequest['payment'];
  notes: string;
  /** Priced by the server, never by the browser. */
  lines: ReadonlyArray<{ name: string; unitPriceCents: number; quantity: number }>;
  totalCents: number;
};

export type OrderEmailSettings = Pick<SiteSettings, 'notifyEmails' | 'bankTransferDetails' | 'adminUrl'>;

function itemsHtml(input: OrderEmailInput): string {
  const rows = input.lines
    .map(
      (line) =>
        `<tr><td style="${CELL}">${escapeHtml(line.name)}</td>` +
        `<td align="right" style="${CELL}">${line.quantity} × ${formatUsd(line.unitPriceCents)}</td>` +
        `<td align="right" style="${CELL}">${formatUsd(line.unitPriceCents * line.quantity)}</td></tr>`,
    )
    .join('');
  const total =
    `<tr><td colspan="2" style="padding:12px 0 0 0;font-size:16px;font-weight:bold;">Total</td>` +
    `<td align="right" style="padding:12px 0 0 0;font-size:16px;font-weight:bold;">${formatUsd(input.totalCents)}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;">${rows}${total}</table>`;
}

function itemsText(input: OrderEmailInput): string[] {
  return [
    ...input.lines.map(
      (line) =>
        `- ${line.name}: ${line.quantity} x ${formatUsd(line.unitPriceCents)} = ${formatUsd(line.unitPriceCents * line.quantity)}`,
    ),
    `Total: ${formatUsd(input.totalCents)}`,
  ];
}

function deliveryHtml(delivery: OrderEmailInput['delivery']): string {
  return delivery.method === 'hotel'
    ? labelledHtml('Delivery', `to your hotel, ${escapeHtml(delivery.address)}, on ${escapeHtml(delivery.date)}`)
    : labelledHtml('Delivery', 'pick up from the Cirrus Tours office in Ulaanbaatar');
}

function deliveryText(delivery: OrderEmailInput['delivery']): string {
  return delivery.method === 'hotel'
    ? `Delivery: to your hotel, ${delivery.address}, on ${delivery.date}`
    : 'Delivery: pick up from the Cirrus Tours office in Ulaanbaatar';
}

const PAYMENT_LABEL: Record<OrderEmailInput['payment'], string> = {
  card: 'Card',
  qpay: 'QPay',
  bank: 'Bank transfer',
};

/** The confirmation the customer gets right after checkout. */
export function buildCustomerEmail(input: OrderEmailInput, settings: OrderEmailSettings): OutgoingEmail {
  const bank = settings.bankTransferDetails.trim();

  let nextHtml: string;
  let nextText: string;
  if (input.payment === 'bank') {
    if (bank) {
      nextHtml =
        paragraphHtml('To pay by bank transfer, send the total to:') +
        `<p style="margin:0 0 16px 0;padding:12px 16px;background-color:#f4f7fa;">${multilineHtml(bank)}</p>` +
        paragraphHtml(`Use <strong>${escapeHtml(input.code)}</strong> as the payment reference.`);
      nextText = `To pay by bank transfer, send the total to:\n${bank}\nUse ${input.code} as the payment reference.`;
    } else {
      nextHtml = paragraphHtml(
        `We'll email you the bank transfer details shortly. Use <strong>${escapeHtml(input.code)}</strong> as the payment reference.`,
      );
      nextText = `We'll email you the bank transfer details shortly. Use ${input.code} as the payment reference.`;
    }
  } else {
    nextHtml = paragraphHtml("We'll email you a secure payment link shortly.");
    nextText = "We'll email you a secure payment link shortly.";
  }

  const notes = input.notes.trim();

  const bodyHtml =
    paragraphHtml(`Hi ${escapeHtml(input.contact.name)},`) +
    paragraphHtml(`Thank you for your order. Your order code is <strong>${escapeHtml(input.code)}</strong>.`) +
    itemsHtml(input) +
    deliveryHtml(input.delivery) +
    labelledHtml('Payment', escapeHtml(PAYMENT_LABEL[input.payment])) +
    (notes ? labelledHtml('Your notes', multilineHtml(notes)) : '') +
    nextHtml;

  const text = [
    `Hi ${input.contact.name},`,
    '',
    `Thank you for your order. Your order code is ${input.code}.`,
    '',
    ...itemsText(input),
    '',
    deliveryText(input.delivery),
    `Payment: ${PAYMENT_LABEL[input.payment]}`,
    ...(notes ? [`Your notes: ${notes}`] : []),
    '',
    nextText,
    '',
    EMAIL_FOOTER,
  ].join('\n');

  return {
    to: input.contact.email,
    subject: `Your Cirrus Tours order ${input.code}`,
    html: renderLayout({
      preheader: `We received your order ${input.code}.`,
      heading: `Order ${input.code}`,
      bodyHtml,
      footerText: EMAIL_FOOTER,
    }),
    text,
  };
}

/** The notification staff get at `notifyEmails`. Returns `undefined` when no address is set. */
export function buildStaffEmail(input: OrderEmailInput, settings: OrderEmailSettings): OutgoingEmail | undefined {
  if (settings.notifyEmails.length === 0) return undefined;

  const link = adminLink(settings.adminUrl, 'orders', input.code);
  const { contact, delivery } = input;
  const notes = input.notes.trim();

  const deliveryLine =
    delivery.method === 'hotel' ? `hotel, ${delivery.address}, on ${delivery.date}` : 'pick up from the office';

  const bodyHtml =
    paragraphHtml(`A new order, <strong>${escapeHtml(input.code)}</strong>, came in for ${formatUsd(input.totalCents)}.`) +
    labelledHtml('Customer', escapeHtml(contact.name)) +
    labelledHtml('Email', escapeHtml(contact.email)) +
    labelledHtml('Phone', escapeHtml(contact.phone)) +
    itemsHtml(input) +
    labelledHtml('Delivery', escapeHtml(deliveryLine)) +
    labelledHtml('Payment', escapeHtml(PAYMENT_LABEL[input.payment])) +
    (notes ? labelledHtml('Notes', multilineHtml(notes)) : '') +
    (link
      ? paragraphHtml(
          `<a href="${escapeHtml(link)}" style="color:#1f6fb2;font-weight:bold;">Open ${escapeHtml(input.code)} in the admin</a>`,
        )
      : '');

  const text = [
    `A new order, ${input.code}, came in for ${formatUsd(input.totalCents)}.`,
    '',
    `Customer: ${contact.name}`,
    `Email: ${contact.email}`,
    `Phone: ${contact.phone}`,
    '',
    ...itemsText(input),
    '',
    `Delivery: ${deliveryLine}`,
    `Payment: ${PAYMENT_LABEL[input.payment]}`,
    ...(notes ? [`Notes: ${notes}`] : []),
    ...(link ? ['', `Open in the admin: ${link}`] : []),
    '',
    EMAIL_FOOTER,
  ].join('\n');

  return {
    to: settings.notifyEmails,
    subject: `New order ${input.code} · ${formatUsd(input.totalCents)}`,
    html: renderLayout({
      preheader: `New order ${input.code}.`,
      heading: `New order ${input.code}`,
      bodyHtml,
      footerText: EMAIL_FOOTER,
    }),
    text,
  };
}

/**
 * Sends each email with `afterResponse`: not awaited past the response on Vercel, awaited elsewhere.
 * A failed send is logged as `<kind> email failed code=<code>` and never thrown. Nothing else is logged.
 * `kind` is `'order'` or `'booking'`.
 */
export function sendAfterResponse(kind: 'order' | 'booking', code: string, emails: ReadonlyArray<OutgoingEmail>): Promise<void> {
  const sends = emails.map((email) =>
    sendEmail(email).catch(() => {
      console.error(`${kind} email failed code=${code}`);
    }),
  );
  return afterResponse(Promise.allSettled(sends));
}

/** Customer confirmation first, then the staff notification when `notifyEmails` is set. */
export function sendOrderEmails(input: OrderEmailInput, settings: OrderEmailSettings): Promise<void> {
  const emails = [buildCustomerEmail(input, settings), buildStaffEmail(input, settings)].filter(
    (email): email is OutgoingEmail => email !== undefined,
  );
  return sendAfterResponse('order', input.code, emails);
}
