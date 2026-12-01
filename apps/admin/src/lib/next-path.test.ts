import { describe, expect, it } from 'vitest';
import { safeNext } from './next-path';

describe('safeNext', () => {
  it('keeps same-origin paths with query and hash', () => {
    expect(safeNext('/orders')).toBe('/orders');
    expect(safeNext('/orders?status=paid#top')).toBe('/orders?status=paid#top');
    expect(safeNext('/staff')).toBe('/staff');
  });

  it('falls back to the dashboard when missing or empty', () => {
    expect(safeNext(null)).toBe('/');
    expect(safeNext(undefined)).toBe('/');
    expect(safeNext('')).toBe('/');
  });

  it('rejects other origins and protocol-relative URLs', () => {
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('//evil.example/path')).toBe('/');
    expect(safeNext('javascript:alert(1)')).toBe('/');
    expect(safeNext('orders')).toBe('/');
  });

  it('rejects backslash and control-character tricks', () => {
    expect(safeNext('/\\evil.example')).toBe('/');
    expect(safeNext('/\t/evil.example')).toBe('/');
    expect(safeNext('/\n/evil.example')).toBe('/');
  });

  it('never redirects back to the login page', () => {
    expect(safeNext('/login')).toBe('/');
    expect(safeNext('/login?next=/orders')).toBe('/');
  });
});
