import { describe, expect, it } from 'vitest';
import { ApiError } from './api/client';
import { RETRY_MESSAGE, VALIDATION_SUMMARY, classifyOrderError, firstInvalidField } from './checkout-errors';

const lines = [
  { item: { id: 'poncho', name: 'Rain poncho' } },
  { item: { id: 'bottle', name: 'Steel bottle' } },
  { item: { id: 'hat', name: 'Sun hat' } },
];

describe('classifyOrderError', () => {
  it('maps validation field paths to input names', () => {
    const error = new ApiError(422, 'VALIDATION_FAILED', 'Invalid.', {
      'contact.name': 'Name is required.',
      'contact.email': 'Bad email.',
      'contact.phone': 'Too short.',
      'delivery.address': 'Address is required.',
      'delivery.date': 'Choose a later date.',
      notes: 'Too long.',
    });
    expect(classifyOrderError(error, lines)).toEqual({
      kind: 'validation',
      message: VALIDATION_SUMMARY,
      fieldErrors: {
        name: 'Name is required.',
        email: 'Bad email.',
        phone: 'Too short.',
        address: 'Address is required.',
        date: 'Choose a later date.',
        notes: 'Too long.',
      },
    });
  });

  it('adds unmapped messages to the summary instead of dropping them', () => {
    const error = new ApiError(422, 'VALIDATION_FAILED', 'Invalid.', { 'items.1': 'Too many.', 'contact.email': 'Bad email.' });
    expect(classifyOrderError(error, lines)).toEqual({
      kind: 'validation',
      message: `${VALIDATION_SUMMARY} Too many.`,
      fieldErrors: { email: 'Bad email.' },
    });
  });

  it('uses the plain summary when validation sends no fields', () => {
    expect(classifyOrderError(new ApiError(422, 'VALIDATION_FAILED', 'Invalid.'), lines)).toEqual({
      kind: 'validation',
      message: VALIDATION_SUMMARY,
      fieldErrors: {},
    });
  });

  it('resolves ITEM_UNAVAILABLE item indexes against the lines that were sent', () => {
    const error = new ApiError(422, 'ITEM_UNAVAILABLE', 'Gone.', { 'items.0': 'Gone.', 'items.2': 'Gone.' });
    expect(classifyOrderError(error, lines)).toEqual({ kind: 'unavailable', ids: ['poncho', 'hat'], names: ['Rain poncho', 'Sun hat'] });
  });

  it('falls back to retry when no unavailable index matches a line', () => {
    const error = new ApiError(422, 'ITEM_UNAVAILABLE', 'Gone.', { 'items.9': 'Gone.' });
    expect(classifyOrderError(error, lines)).toEqual({ kind: 'retry', message: RETRY_MESSAGE });
  });

  it('passes the PRICE_CHANGED message through', () => {
    const error = new ApiError(409, 'PRICE_CHANGED', 'Some prices have changed. Please review your cart.');
    expect(classifyOrderError(error, lines)).toEqual({ kind: 'price-changed', message: 'Some prices have changed. Please review your cart.' });
  });

  it.each([
    ['a 500', new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong.')],
    ['an HTML 502', new ApiError(502, 'HTTP_ERROR', 'The request failed (HTTP 502).')],
    ['a network error', new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server.')],
    ['an unknown 4xx', new ApiError(429, 'RATE_LIMITED', 'Slow down.')],
    ['a plain Error', new Error('boom')],
    ['a non-error', 'oops'],
  ])('asks to retry on %s', (_label, error) => {
    expect(classifyOrderError(error, lines)).toEqual({ kind: 'retry', message: RETRY_MESSAGE });
  });

  it('uses the specified retry wording', () => {
    expect(RETRY_MESSAGE).toBe("We couldn't place your order. Please check your connection and try again.");
  });
});

describe('firstInvalidField', () => {
  it('returns the first field in page order, not insertion order', () => {
    expect(firstInvalidField({ notes: 'x', email: 'x', date: 'x' })).toBe('email');
  });

  it('returns undefined when there are no errors', () => {
    expect(firstInvalidField({})).toBeUndefined();
  });
});
