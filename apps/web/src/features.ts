/**
 * Switches for parts of the site that are built but not public yet. Vite inlines these at build time,
 * so a switched-off page is left out of the routes (it 404s) and out of the navigation.
 */

/** The gear marketplace and its checkout. Hidden until the client reopens it: set VITE_MARKETPLACE=on. */
export const marketplaceEnabled = import.meta.env.VITE_MARKETPLACE === 'on';
