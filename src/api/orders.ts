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

/**
 * Front-end stub: waits briefly and returns a made-up order number.
 * TODO(back-end): POST `request` to the orders endpoint and return its response; throw on a non-2xx status
 * with a message the customer can read. For card and QPay, the response will also need a payment URL or QR code.
 */
export async function placeOrder(request: OrderRequest): Promise<OrderConfirmation> {
  await new Promise((resolve) => setTimeout(resolve, 900));
  if (request.items.length === 0) throw new Error('Your cart is empty.');
  return { orderId: 'CT-' + Date.now().toString(36).toUpperCase(), status: 'pending_payment' };
}
