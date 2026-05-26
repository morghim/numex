/**
 * Unit tests for Response Cache Service
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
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

  it('returns null when entry is expired', () => {
    vi.useFakeTimers();
    setCachedResponse('exp', 'data');
    vi.advanceTimersByTime(11 * 60 * 1000); // 11 min past cache time
    expect(getCachedResponse('exp', { ttlMs: 10 * 60 * 1000 })).toBeNull();
    vi.useRealTimers();
  });

  it('accepts options with stage for logging', () => {
    setCachedResponse('staged', 'out');
    expect(getCachedResponse('staged', { stage: 'planning' })).toBe('out');
  });

  it('evicts oldest entry when cache reaches MAX_ENTRIES', () => {
    vi.useFakeTimers();
    for (let i = 0; i < 500; i++) {
      vi.advanceTimersByTime(1);
      setCachedResponse(`prompt-${i}`, `response-${i}`);
    }
    setCachedResponse('prompt-500', 'response-500');
    expect(getCachedResponse('prompt-0')).toBeNull();
    expect(getCachedResponse('prompt-500')).toBe('response-500');
    vi.useRealTimers();
  });
});
