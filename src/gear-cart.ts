import { useSyncExternalStore } from 'react';
import { gear } from './gear';

/** Item id → quantity. Only items with a quantity above zero are kept. */
export type GearCart = Record<string, number>;

const storageKey = 'cirrus-gear-cart';
const maxQuantity = 20;
const listeners = new Set<() => void>();

// Shared by the marketplace and the planner, and kept for the browser tab so a reload doesn't empty it.
let cart: GearCart = load();

function load(): GearCart {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}');
    if (!saved || typeof saved !== 'object') return {};
    const valid: GearCart = {};
    for (const item of gear) {
      const quantity = (saved as Record<string, unknown>)[item.id];
      if (typeof quantity === 'number' && Number.isInteger(quantity) && quantity > 0) valid[item.id] = Math.min(quantity, maxQuantity);
    }
    return valid;
  } catch {
    return {};
  }
}

export function setGearQuantity(id: string, quantity: number) {
  const next = { ...cart };
  if (quantity > 0) next[id] = Math.min(quantity, maxQuantity);
  else delete next[id];
  save(next);
}

export function clearGearCart() {
  save({});
}

function save(next: GearCart) {
  cart = next;
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(cart));
  } catch {
    // Storage can be unavailable (private mode, quota); the cart still works for this page view.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useGearCart() {
  return useSyncExternalStore(subscribe, () => cart, () => cart);
}

export function summarizeCart(current: GearCart) {
  const items = gear.filter((item) => current[item.id] > 0).map((item) => ({ item, quantity: current[item.id] }));
  return {
    items,
    count: items.reduce((sum, { quantity }) => sum + quantity, 0),
    totalCents: items.reduce((sum, { item, quantity }) => sum + item.priceCents * quantity, 0),
  };
}
