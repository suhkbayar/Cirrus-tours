import { gearItems, getDb, tourPhotos, tours } from '@cirrus/db';
import { count, eq, or, sql } from 'drizzle-orm';

export type UploadTarget = { kind: 'tours' | 'gear'; id: string; file: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Gear ids are slugs such as "headlamp". */
const GEAR_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const FILE_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Splits `tours/<tourId>/<file>` or `gear/<gearId>/<file>`. Returns null for anything else: another prefix, extra
 * segments, a malformed id, `..` in the file name or characters outside `A-Za-z0-9._-`.
 */
export function parseUploadPathname(pathname: string): UploadTarget | null {
  const match = /^(tours|gear)\/([^/]+)\/([^/]+)$/.exec(pathname);
  if (!match) return null;
  const [, kind, id, file] = match;
  if (!FILE_PATTERN.test(file) || file.includes('..')) return null;
  if (kind === 'tours' ? !UUID_PATTERN.test(id) : !GEAR_ID_PATTERN.test(id)) return null;
  return { kind: kind as UploadTarget['kind'], id, file };
}

/** Whether the tour (by uuid) or gear item (by slug) the upload is for exists. */
export async function uploadTargetExists(target: UploadTarget): Promise<boolean> {
  const db = getDb();
  const rows =
    target.kind === 'tours'
      ? await db.select({ id: tours.id }).from(tours).where(eq(tours.id, target.id)).limit(1)
      : await db.select({ id: gearItems.id }).from(gearItems).where(eq(gearItems.id, target.id)).limit(1);
  return rows.length > 0;
}

/**
 * The blob pathname of a URL on Vercel Blob (`tours/<id>/<file>`), or null for any other host (the seeded photos live
 * elsewhere and must never be deleted) or any other prefix.
 */
export function blobPathnameOf(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (!parsed.hostname.endsWith('.blob.vercel-storage.com')) return null;
  let pathname: string;
  try {
    pathname = decodeURIComponent(parsed.pathname.slice(1));
  } catch {
    return null;
  }
  return parseUploadPathname(pathname) ? pathname : null;
}

/** Whether the upload is a tour's card clip, which goes through the video limits instead of the photo ones. */
export function isVideoTarget(target: UploadTarget): boolean {
  return target.kind === 'tours' && target.file.toLowerCase().endsWith('.mp4');
}

/** Whether any tour photo, tour clip or poster, or gear photo still points at this URL (a duplicated tour shares its blobs). */
export async function blobUrlInUse(url: string): Promise<boolean> {
  const db = getDb();
  const [photos] = await db.select({ n: count() }).from(tourPhotos).where(eq(tourPhotos.url, url));
  if (photos.n > 0) return true;
  const [videos] = await db
    .select({ n: count() })
    .from(tours)
    .where(or(sql`${tours.video}->>'url' = ${url}`, sql`${tours.video}->>'posterUrl' = ${url}`));
  if (videos.n > 0) return true;
  const [gear] = await db.select({ n: count() }).from(gearItems).where(eq(gearItems.photoUrl, url));
  return gear.n > 0;
}
