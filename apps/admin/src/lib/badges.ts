import { api } from './api';

export type SidebarBadges = {
  bookingsNew: number;
  ordersPending: number;
  reviewsPending: number;
};

export const EMPTY_SIDEBAR_BADGES: SidebarBadges = {
  bookingsNew: 0,
  ordersPending: 0,
  reviewsPending: 0,
};

export const BADGE_REFRESH_MS = 60_000;

export type BadgeRefreshEnvironment = {
  isVisible: () => boolean;
  onFocus: (listener: () => void) => () => void;
  every: (milliseconds: number, listener: () => void) => () => void;
};

export function fetchSidebarBadges(): Promise<SidebarBadges> {
  return api<SidebarBadges>('/api/admin/badges');
}

function browserEnvironment(): BadgeRefreshEnvironment {
  return {
    isVisible: () => document.visibilityState === 'visible',
    onFocus: (listener) => {
      window.addEventListener('focus', listener);
      return () => window.removeEventListener('focus', listener);
    },
    every: (milliseconds, listener) => {
      const timer = window.setInterval(listener, milliseconds);
      return () => window.clearInterval(timer);
    },
  };
}

type BadgeRefreshOptions = {
  environment?: BadgeRefreshEnvironment;
  request?: () => Promise<SidebarBadges>;
  onError?: (error: unknown) => void;
};

/** Initial load, focus refresh, and one visible-tab refresh per minute. Returns an unsubscribe function. */
export function startBadgeRefresh(
  onBadges: (badges: SidebarBadges) => void,
  { environment = browserEnvironment(), request = fetchSidebarBadges, onError = () => undefined }: BadgeRefreshOptions = {},
): () => void {
  let stopped = false;
  let inFlight: Promise<void> | null = null;

  function refresh() {
    if (stopped || !environment.isVisible() || inFlight) return;
    inFlight = request()
      .then((badges) => {
        if (!stopped) onBadges(badges);
      })
      .catch((error: unknown) => {
        if (!stopped) onError(error);
      })
      .finally(() => {
        inFlight = null;
      });
  }

  const removeFocus = environment.onFocus(refresh);
  const removeTimer = environment.every(BADGE_REFRESH_MS, refresh);
  refresh();

  return () => {
    stopped = true;
    removeFocus();
    removeTimer();
  };
}
