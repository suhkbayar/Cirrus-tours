import type { PublicSettings } from '@cirrus/db/types';
import { useEffect, useSyncExternalStore } from 'react';

/*
 * Contact settings the staff edit in the admin. The page fetches them once from /api/settings and keeps them
 * in memory. Until that answers (and for good if it fails) the values come from the build-time VITE_*
 * variables, so the site works offline and before anything is configured.
 */

export type SiteContact = {
  inquiryEmail: string | undefined;
  /** International format, digits only. */
  whatsappNumber: string | undefined;
  messengerPage: string | undefined;
};

type BuildEnv = {
  VITE_INQUIRY_EMAIL?: string;
  VITE_WHATSAPP_NUMBER?: string;
  VITE_MESSENGER_PAGE?: string;
};

const digitsOnly = (value: string | undefined) => value?.replace(/\D/g, '');
const trimmed = (value: string | undefined) => value?.trim();

/** Non-empty remote value first, then the VITE_* value, then undefined. An empty remote value means "not set". */
export function resolveSiteSettings(remote: Partial<PublicSettings> | null | undefined, env: BuildEnv): SiteContact {
  return {
    inquiryEmail: trimmed(remote?.inquiryEmail) || trimmed(env.VITE_INQUIRY_EMAIL) || undefined,
    whatsappNumber: digitsOnly(remote?.whatsappNumber) || digitsOnly(env.VITE_WHATSAPP_NUMBER) || undefined,
    messengerPage: trimmed(remote?.messengerPage) || trimmed(env.VITE_MESSENGER_PAGE) || undefined,
  };
}

const buildEnv = () => import.meta.env as BuildEnv;

let remote: Partial<PublicSettings> | null = null;
let snapshot: SiteContact = resolveSiteSettings(null, buildEnv());
let request: Promise<void> | undefined;
const listeners = new Set<() => void>();

function parseRemote(body: unknown): Partial<PublicSettings> {
  const source = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const picked: Partial<PublicSettings> = {};
  for (const key of ['inquiryEmail', 'whatsappNumber', 'messengerPage'] as const) {
    if (typeof source[key] === 'string') picked[key] = source[key];
  }
  return picked;
}

/**
 * Fetches /api/settings once per page load and notifies subscribers. Later calls return the same promise.
 * It never rejects and never retries: on any failure the build-time fallbacks stay in use.
 */
export function loadSiteSettings(): Promise<void> {
  request ??= (async () => {
    try {
      const response = await fetch('/api/settings', { headers: { accept: 'application/json' } });
      if (!response.ok) return;
      remote = parseRemote(await response.json());
      snapshot = resolveSiteSettings(remote, buildEnv());
      for (const listener of listeners) listener();
    } catch {
      // Offline, blocked, or a bad response: keep the fallbacks.
    }
  })();
  return request;
}

/** Test helper: forgets everything so the next load fetches again. */
export function resetSiteSettingsForTests(): void {
  remote = null;
  request = undefined;
  snapshot = resolveSiteSettings(null, buildEnv());
  listeners.clear();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The settings as of now, without subscribing. A stable object until the fetch lands. */
export const currentSiteSettings = (): SiteContact => snapshot;

const getSnapshot = currentSiteSettings;

/** Contact settings for the page: the admin's values once loaded, the VITE_* values before that or on error. */
export function useSiteSettings(): SiteContact {
  useEffect(() => {
    void loadSiteSettings();
  }, []);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
