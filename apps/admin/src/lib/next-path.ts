/**
 * The path to return to after signing in, taken from the `next` query parameter.
 * Only same-origin paths are accepted ("/orders?x=1"), so a crafted link can't send a user to another site.
 * Anything else, and the login page itself, falls back to the dashboard.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/';
  // Control characters (tabs, newlines) are stripped by browsers inside URLs, which could turn "/\t/evil.com" into "//evil.com".
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(next)) return '/';
  if (next === '/login' || next.startsWith('/login?') || next.startsWith('/login/')) return '/';
  return next;
}
