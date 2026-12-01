import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as entry from '../api/index.js';
import * as app from './app.js';

// Vercel deploys every file under api/ as its own function. Helpers or tests there become extra (broken)
// functions and can push a Hobby deployment over its function limit, so api/ holds only the entry.
describe('Vercel entry', () => {
  it('api/ contains only index.ts', () => {
    expect(readdirSync(new URL('../api', import.meta.url))).toEqual(['index.ts']);
  });

  it('re-exports every method handler from server/app', () => {
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const) {
      expect(entry[method]).toBe(app[method]);
    }
  });
});
