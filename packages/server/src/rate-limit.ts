import { createHash, randomBytes } from 'node:crypto';
import { consumeRateLimit, deleteExpiredRateLimits } from '@cirrus/db';
import { HttpError } from './http.js';

export type RateLimitOptions = {
  /** A short name for what is limited, such as 'orders'. Part of the key, so buckets never share a counter. */
  bucket: string;
  /** How many requests one client may make per window. The request after that gets a 429. */
  limit: number;
  windowSeconds: number;
  /** Returns a number in [0, 1). Only tests set this; it decides when expired rows are cleaned up. */
  random?: () => number;
};

/** The share of calls that also delete expired rows. */
const CLEANUP_PROBABILITY = 0.01;

const UNKNOWN_CLIENT = 'unknown';

let warnedAboutSalt = false;

/** The first `x-forwarded-for` entry, trimmed. Missing or empty gives one shared 'unknown' client. */
export function clientIp(request: Request): string {
  const first = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return first ? first : UNKNOWN_CLIENT;
}

/**
 * The stored key: sha256 over bucket, client address and salt, as hex. The raw address is never stored or logged.
 * The salt is read on every call. A missing `RATE_LIMIT_SALT` still limits (with an empty salt) and warns once,
 * so a forgotten variable cannot break the public forms.
 */
export function rateLimitKey(bucket: string, ip: string): string {
  const salt = process.env.RATE_LIMIT_SALT ?? '';
  if (!salt && !warnedAboutSalt) {
    warnedAboutSalt = true;
    console.warn('RATE_LIMIT_SALT is not set: rate-limit keys are hashed without a salt.');
  }
  return createHash('sha256').update(bucket + ip + salt).digest('hex');
}

/**
 * Builds a limiter for one bucket. Call `await limit(context)` first in a route handler, before the body is read,
 * so every POST counts, valid or not. Over the limit it throws 429 RATE_LIMITED with a Retry-After header.
 *
 * If the database call fails, the request is let through (fail open): the routes need the database anyway,
 * and a counter outage must not take the forms down. The error is logged without the client address.
 */
export function rateLimit(options: RateLimitOptions): (context: { request: Request }) => Promise<void> {
  const { bucket, limit, windowSeconds, random = Math.random } = options;

  return async ({ request }) => {
    const key = rateLimitKey(bucket, clientIp(request));

    let usage;
    try {
      usage = await consumeRateLimit({ key, windowSeconds });
    } catch (error) {
      console.error(`rate limit check failed bucket=${bucket}`, error instanceof Error ? error.name : 'error');
      return;
    }

    if (random() < CLEANUP_PROBABILITY) {
      try {
        await deleteExpiredRateLimits();
      } catch {
        console.error(`rate limit cleanup failed bucket=${bucket}`);
      }
    }

    if (usage.count > limit) {
      throw new HttpError(
        429,
        'RATE_LIMITED',
        'Too many requests. Please try again in a few minutes.',
        undefined,
        { 'retry-after': String(usage.retryAfterSeconds) },
      );
    }
  };
}

/** True when a honeypot field holds anything but whitespace. Real people never see the field. */
export function isHoneypotTripped(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

// The same alphabet as the real codes in @cirrus/db: no 0, O, 1 or I.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A believable reference such as CT-K7M2PQ9X for a request that was thrown away. Nothing is stored under it. */
export function fakeReference(prefix: 'CT' | 'BK'): string {
  const bytes = randomBytes(8);
  let code = '';
  for (const byte of bytes) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  return `${prefix}-${code}`;
}
