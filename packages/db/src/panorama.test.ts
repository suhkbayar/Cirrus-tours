import { describe, expect, it } from 'vitest';
import { tourDayInputSchema } from './admin-tours.js';
import { panoramaEmbedUrl } from './types.js';

const url =
  'https://www.google.com/maps/embed?pb=!4v1766800000000!6m8!1m7!1sAbC-dEf_123!2m2!1d47.98!2d107.46!3f90!4f0!5f0.78';
const place = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2674!2d106.9!3d47.9!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1';

describe('panoramaEmbedUrl', () => {
  it('takes the address out of the pasted iframe code, or as it is', () => {
    expect(panoramaEmbedUrl(`<iframe src="${url}" width="600" height="450" allowfullscreen></iframe>`)).toBe(url);
    expect(panoramaEmbedUrl(`  ${url}\n`)).toBe(url);
  });

  it.each([
    ['an ordinary map', place],
    ['another host', url.replace('www.google.com', 'www.google.com.evil.test')],
    ['a user part', url.replace('https://', 'https://user@')],
    ['http', url.replace('https:', 'http:')],
    ['a script', 'javascript:alert(1)'],
    ['a share link', 'https://maps.app.goo.gl/abc'],
    ['nothing', ''],
  ])('refuses %s', (_name, input) => {
    expect(panoramaEmbedUrl(input)).toBeNull();
  });
});

describe('tourDayInputSchema.panoramaUrl', () => {
  it('stores the bare address, null when empty or missing, and refuses the rest', () => {
    expect(tourDayInputSchema.parse({ panoramaUrl: `<iframe src="${url}"></iframe>` }).panoramaUrl).toBe(url);
    expect(tourDayInputSchema.parse({ panoramaUrl: '' }).panoramaUrl).toBeNull();
    expect(tourDayInputSchema.parse({}).panoramaUrl).toBeNull();
    expect(tourDayInputSchema.safeParse({ panoramaUrl: place }).success).toBe(false);
  });
});
