/**
 * Unit tests for Response Cache Service
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { getCachedResponse, setCachedResponse, clearResponseCache } from '../response-cache.service.js';

describe('Response Cache Service', () => {
  beforeEach(clearResponseCache);

  it('returns null when no cache', () => {
    expect(getCachedResponse('hello')).toBeNull();
  });

  it('returns cached response after set', () => {
    setCachedResponse('prompt1', 'response1');
    expect(getCachedResponse('prompt1')).toBe('response1');
  });

  it('different prompts get different cache entries', () => {
    setCachedResponse('a', 'r1');
    setCachedResponse('b', 'r2');
    expect(getCachedResponse('a')).toBe('r1');
    expect(getCachedResponse('b')).toBe('r2');
  });

  it('clearResponseCache removes all', () => {
    setCachedResponse('x', 'y');
    clearResponseCache();
    expect(getCachedResponse('x')).toBeNull();
  });
});
