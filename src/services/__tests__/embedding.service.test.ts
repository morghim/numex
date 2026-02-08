/**
 * Unit Tests for Embedding Service
 * Tests initialization, embed, and embedBatch methods.
 * Uses mock for fastembed since the real model requires download.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock fastembed module
vi.mock('fastembed', () => {
  const mockModel = {
    queryEmbed: vi.fn().mockResolvedValue(new Array(384).fill(0.1)),
    embed: vi.fn().mockImplementation(async function* (texts: string[]) {
      yield texts.map(() => new Array(384).fill(0.1));
    }),
  };

  return {
    FlagEmbedding: {
      init: vi.fn().mockResolvedValue(mockModel),
    },
    EmbeddingModel: {
      BGESmallEN: 'fast-bge-small-en',
      BGEBaseEN: 'fast-bge-base-en',
      AllMiniLML6V2: 'fast-all-MiniLM-L6-v2',
    },
  };
});

describe('EmbeddingService', () => {
  let EmbeddingService: any;
  
  beforeEach(async () => {
    vi.resetModules();
    const mod = await import('../embedding.service');
    EmbeddingService = mod.EmbeddingService;
  });

  it('should create an instance', () => {
    const svc = new EmbeddingService();
    expect(svc).toBeDefined();
    expect(svc.isAvailable()).toBe(true);
  });

  it('should return correct embedding dimension', () => {
    const svc = new EmbeddingService();
    expect(svc.getDimension()).toBe(384);
  });

  it('should generate an embedding for text', async () => {
    const svc = new EmbeddingService();
    const result = await svc.embed('Hello world');
    expect(result).toBeInstanceOf(Float32Array);
    expect(result!.length).toBe(384);
  });

  it('should generate batch embeddings', async () => {
    const svc = new EmbeddingService();
    const results = await svc.embedBatch(['text one', 'text two']);
    expect(results).toBeInstanceOf(Array);
    expect(results!.length).toBe(2);
    expect(results![0]).toBeInstanceOf(Float32Array);
    expect(results![0].length).toBe(384);
  });

  it('should handle empty batch', async () => {
    const svc = new EmbeddingService();
    const results = await svc.embedBatch([]);
    expect(results).toEqual([]);
  });

  it('should cache the model after first initialization', async () => {
    const svc = new EmbeddingService();
    const r1 = await svc.embed('first');
    const r2 = await svc.embed('second');
    expect(r1).toBeInstanceOf(Float32Array);
    expect(r2).toBeInstanceOf(Float32Array);

    // FlagEmbedding.init should only be called once
    const { FlagEmbedding } = await import('fastembed');
    expect(FlagEmbedding.init).toHaveBeenCalledTimes(1);
  });
});
