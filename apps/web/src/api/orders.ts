import type { OrderConfirmation, OrderRequest } from '@cirrus/db/types';
import { ApiError, apiFetch } from './client';

export type { DeliveryMethod, OrderConfirmation, OrderRequest, PaymentMethod } from '@cirrus/db/types';

/**
 * POST /api/orders. Resolves with the confirmation on a 201.
 * Otherwise throws an `ApiError` with `status`, `code`, `message` and `fields`. The codes the checkout handles:
 * `VALIDATION_FAILED` (422), `ITEM_UNAVAILABLE` (422), `PRICE_CHANGED` (409), `NETWORK_ERROR` (status 0)
 * and anything else, which counts as a failure to retry.
 */
export async function placeOrder(request: OrderRequest): Promise<OrderConfirmation> {
  const confirmation = await apiFetch<Partial<OrderConfirmation> | null>('/api/orders', {
    method: 'POST',
    body: request,
    expectStatus: 201,
  });
  if (!confirmation || typeof confirmation.orderId !== 'string' || !confirmation.orderId || confirmation.status !== 'pending_payment') {
    throw new ApiError(201, 'INVALID_RESPONSE', 'The server sent an unreadable answer.');
  }
  return { orderId: confirmation.orderId, status: confirmation.status };
}
