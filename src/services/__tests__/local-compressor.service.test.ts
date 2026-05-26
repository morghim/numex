/**
 * Unit tests for Local Compressor Service
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { compressLongContext, shouldCompress } from '../local-compressor.service.js';

const mutableConfig = vi.hoisted(() => ({ compressorModelUrl: '' }));
vi.mock('../../config/index.js', () => ({ config: mutableConfig }));

describe('Local Compressor Service', () => {
  beforeEach(() => {
    mutableConfig.compressorModelUrl = '';
  });

  it('returns original text and compressed: false when compressor URL not set', async () => {
    const long = 'Some long text that would normally be compressed.';
    const result = await compressLongContext(long);
    expect(result.text).toBe(long);
    expect(result.compressed).toBe(false);
    expect(result.originalTokens).toBeGreaterThan(0);
    expect(result.summaryTokens).toBe(result.originalTokens);
  });

  it('shouldCompress returns false when URL not set', () => {
    expect(shouldCompress('a'.repeat(10000), 2000)).toBe(false);
  });
});
