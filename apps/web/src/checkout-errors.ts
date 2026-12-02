import { ApiError } from './api/client';

/** Pure helpers for the checkout's error handling. They live outside `Checkout.tsx` so tests can reach them. */

/** The `name` attributes of the checkout inputs that the server can reject, in page order. */
export const CHECKOUT_FIELDS = ['name', 'email', 'phone', 'address', 'date', 'notes'] as const;
export type CheckoutField = (typeof CHECKOUT_FIELDS)[number];
export type FieldErrors = Partial<Record<CheckoutField, string>>;

export const RETRY_MESSAGE = "We couldn't place your order. Please check your connection and try again.";
export const VALIDATION_SUMMARY = 'Please check the highlighted details and try again.';

/** Server field path -> checkout input name. */
const FIELD_BY_PATH: Record<string, CheckoutField> = {
  'contact.name': 'name',
  'contact.email': 'email',
  'contact.phone': 'phone',
  'delivery.address': 'address',
  'delivery.date': 'date',
  notes: 'notes',
};

export type OrderErrorOutcome =
  /** The form has mistakes. `message` is the summary; `fieldErrors` sit next to their inputs. */
  | { kind: 'validation'; message: string; fieldErrors: FieldErrors }
  /** The prices moved. Refresh the catalog, keep the form, show `message`. */
  | { kind: 'price-changed'; message: string }
  /** These cart lines can't be bought any more. Remove `ids` and tell the visitor `names`. */
  | { kind: 'unavailable'; ids: string[]; names: string[] }
  /** Network error, 5xx or anything unrecognised. */
  | { kind: 'retry'; message: string };

/** The first field with an error, in page order, or undefined. */
export function firstInvalidField(fieldErrors: FieldErrors): CheckoutField | undefined {
  return CHECKOUT_FIELDS.find((field) => fieldErrors[field]);
}

/** Index N of an `items.N` path, or undefined. */
function itemIndex(path: string): number | undefined {
  const match = /^items\.(\d+)$/.exec(path);
  return match ? Number(match[1]) : undefined;
}

/**
 * Turns whatever `placeOrder` threw into one of four outcomes.
 * `lines` are the cart lines in the order they were sent: `items.N` in an answer is an index into them.
 */
export function classifyOrderError(error: unknown, lines: readonly { item: { id: string; name: string } }[]): OrderErrorOutcome {
  const retry: OrderErrorOutcome = { kind: 'retry', message: RETRY_MESSAGE };
  if (!(error instanceof ApiError)) return retry;

  if (error.status === 409 && error.code === 'PRICE_CHANGED') {
    return { kind: 'price-changed', message: error.message };
  }

  if (error.status === 422 && error.code === 'ITEM_UNAVAILABLE') {
    const found = new Map<string, string>();
    for (const path of Object.keys(error.fields)) {
      const index = itemIndex(path);
      const line = index === undefined ? undefined : lines[index];
      if (line) found.set(line.item.id, line.item.name);
    }
    if (found.size === 0) return retry;
    return { kind: 'unavailable', ids: [...found.keys()], names: [...found.values()] };
  }

  if (error.status === 422 && error.code === 'VALIDATION_FAILED') {
    const fieldErrors: FieldErrors = {};
    const unmapped: string[] = [];
    for (const [path, message] of Object.entries(error.fields)) {
      const field = FIELD_BY_PATH[path];
      if (field) fieldErrors[field] ??= message;
      else unmapped.push(message);
    }
    // Nothing to point at: show the server's words, or a plain summary when it sent none.
    const message = unmapped.length > 0 ? `${VALIDATION_SUMMARY} ${unmapped.join(' ')}` : VALIDATION_SUMMARY;
    return { kind: 'validation', message, fieldErrors };
  }

  return retry;
}
