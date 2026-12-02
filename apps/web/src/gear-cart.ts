import { useSyncExternalStore } from 'react';
import type { GearItem } from './gear';

/** Item id → quantity. Only items with a quantity above zero are kept. */
export type GearCart = Record<string, number>;

const storageKey = 'cirrus-gear-cart';
const maxQuantity = 20;
const listeners = new Set<() => void>();

// Shared by the marketplace and the planner, and kept for the browser tab so a reload doesn't empty it.
let cart: GearCart = load();

function load(): GearCart {
  try {
    return parseGearCart(sessionStorage.getItem(storageKey));
  } catch {
    return {};
  }
}

/** Reads the old persisted shape without requiring catalog data to be available yet. */
export function parseGearCart(value: string | null): GearCart {
  try {
    const saved: unknown = JSON.parse(value ?? '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    const raw: GearCart = {};
    for (const [id, quantity] of Object.entries(saved)) {
      if (typeof quantity === 'number' && Number.isInteger(quantity) && quantity > 0) raw[id] = Math.min(quantity, maxQuantity);
    }
    return raw;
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

/** Removes saved ids that are absent or inactive once the API catalog is available. */
export function reconcileGearCart(gear: GearItem[]) {
  const next = validateGearCart(cart, gear);
  if (Object.keys(next).length !== Object.keys(cart).length) save(next);
}

export function validateGearCart(current: GearCart, gear: GearItem[]) {
  const validIds = new Set(gear.filter((item) => item.active).map((item) => item.id));
  return Object.fromEntries(Object.entries(current).filter(([id]) => validIds.has(id)));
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

export function summarizeCart(current: GearCart, gear: GearItem[]) {
  const items = gear.filter((item) => item.active && current[item.id] > 0).map((item) => ({ item, quantity: current[item.id] }));
  return {
    items,
    count: items.reduce((sum, { quantity }) => sum + quantity, 0),
    totalCents: items.reduce((sum, { item, quantity }) => sum + item.priceCents * quantity, 0),
  };
}
