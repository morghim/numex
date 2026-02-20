/**
 * Unit tests for embedding-based deduplication
 */

import { describe, it, expect } from 'vitest';
import { deduplicateBySimilarity } from '../embedding-dedup.js';

describe('embedding-dedup', () => {
  it('returns all indices when no embeddings provided', () => {
    const indices = deduplicateBySimilarity({ texts: ['a', 'b', 'c'] });
    expect(indices).toEqual([0, 1, 2]);
  });

  it('drops duplicate when embeddings are identical', () => {
    const vec = new Float32Array([1, 0, 0]);
    const indices = deduplicateBySimilarity({
      texts: ['x', 'y'],
      embeddings: [vec, vec],
      similarityThreshold: 0.99,
    });
    expect(indices).toEqual([0]);
  });

  it('keeps both when embeddings are orthogonal', () => {
    const a = new Float32Array([1, 0, 0]);
    const b = new Float32Array([0, 1, 0]);
    const indices = deduplicateBySimilarity({
      texts: ['x', 'y'],
      embeddings: [a, b],
      similarityThreshold: 0.92,
    });
    expect(indices).toEqual([0, 1]);
  });
});
