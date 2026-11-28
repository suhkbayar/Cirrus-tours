import type { OrderConfirmation, OrderRequest } from '@cirrus/db/types';

export type { DeliveryMethod, OrderConfirmation, OrderRequest, PaymentMethod } from '@cirrus/db/types';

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
