// Types only, no imports: frontends may `import type` from '@cirrus/db/types' without pulling in server code.

export type DeliveryMethod = 'pickup' | 'hotel';
export type PaymentMethod = 'card' | 'qpay' | 'bank';

export type OrderRequest = {
  items: { id: string; quantity: number }[];
  contact: { name: string; email: string; phone: string };
  delivery: { method: 'pickup' } | { method: 'hotel'; address: string; date: string };
  payment: PaymentMethod;
  notes: string;
  /** The total the customer saw, in US cents. The back-end should recompute it and reject a mismatch. */
  expectedTotalCents: number;
};

export type OrderConfirmation = {
  orderId: string;
  status: 'pending_payment';
};
