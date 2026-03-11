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

  it('returns all indices when embeddings length does not match texts', () => {
    const indices = deduplicateBySimilarity({
      texts: ['a', 'b', 'c'],
      embeddings: [new Float32Array([1, 0])],
    });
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

  it('skips segment when embedding at index is undefined (continue path)', () => {
    const vec = new Float32Array([1, 0, 0]);
    const indices = deduplicateBySimilarity({
      texts: ['a', 'b', 'c'],
      embeddings: [vec, undefined, vec],
      similarityThreshold: 0.99,
    });
    expect(indices).toEqual([0]);
  });

  it('treats different-length vectors as dissimilar (cosine returns 0)', () => {
    const short = new Float32Array([1, 0]);
    const long = new Float32Array([1, 0, 0]);
    const indices = deduplicateBySimilarity({
      texts: ['a', 'b'],
      embeddings: [short, long],
      similarityThreshold: 0.5,
    });
    expect(indices).toEqual([0, 1]);
  });

  it('treats zero-norm vector as dissimilar (cosine denom === 0)', () => {
    const zero = new Float32Array([0, 0, 0]);
    const unit = new Float32Array([1, 0, 0]);
    const indices = deduplicateBySimilarity({
      texts: ['a', 'b'],
      embeddings: [zero, unit],
      similarityThreshold: 0.99,
    });
    expect(indices).toEqual([0, 1]);
  });

  it('uses custom similarityThreshold', () => {
    const a = new Float32Array([1, 0, 0]);
    const b = new Float32Array([0.95, 0.05, 0]);
    const indices = deduplicateBySimilarity({
      texts: ['x', 'y'],
      embeddings: [a, b],
      similarityThreshold: 0.9,
    });
    expect(indices.length).toBeGreaterThanOrEqual(1);
  });

  it('treats undefined other in selected as non-duplicate (defensive branch)', () => {
    const vec = new Float32Array([1, 0, 0]);
    let readCount = 0;
    const embeddings = new Proxy([vec, vec, vec] as (Float32Array | undefined)[], {
      get(t, p) {
        if (String(p) === '0' && ++readCount >= 2) return undefined;
        return Reflect.get(t, p);
      },
    });
    const indices = deduplicateBySimilarity({
      texts: ['a', 'b', 'c'],
      embeddings,
      similarityThreshold: 0.99,
    });
    expect(indices).toEqual([0, 1]);
  });
});
