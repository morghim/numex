/**
 * Embedding Service
 * Provides vector embeddings for semantic search using fastembed (local, free).
 * Lazily initializes the model on first use.
 */

import { logger } from '../utils/logger.js';
import { config } from '../config/index.js';

// fastembed types — imported dynamically to avoid top-level errors if native deps are missing
type FlagEmbeddingInstance = {
  queryEmbed(query: string): Promise<number[]>;
  embed(texts: string[], batchSize?: number): AsyncGenerator<number[][], void, unknown>;
};

/** Default embedding dimension for BGESmallEN */
const DEFAULT_DIM = 384;

export class EmbeddingService {
  private model: FlagEmbeddingInstance | null = null;
  private initPromise: Promise<FlagEmbeddingInstance | null> | null = null;
  private available = true;

  /**
   * Lazily initialize the fastembed model.
   * Downloads the model on first use (~80MB for BGESmallEN).
   */
  private async getModel(): Promise<FlagEmbeddingInstance | null> {
    if (this.model) return this.model;
    if (!this.available) return null;

    // Prevent multiple parallel init calls
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const { FlagEmbedding, EmbeddingModel } = await import('fastembed');

        // Resolve model name from config
        const modelName = config.embeddingModel || 'BGESmallEN';
        const modelEnum = (EmbeddingModel as Record<string, string>)[modelName];
        if (!modelEnum) {
          logger.warn(`⚠️ Unknown embedding model "${modelName}", falling back to BGESmallEN`);
        }

        logger.info(`🧠 Initializing embedding model: ${modelName} (first run may download ~80MB)...`);

        this.model = await FlagEmbedding.init({
          model: (modelEnum || EmbeddingModel.BGESmallEN) as any,
          showDownloadProgress: true,
        });

        logger.info(`✅ Embedding model initialized: ${modelName}`);
        return this.model;
      } catch (error: any) {
        logger.error(`❌ Failed to initialize embedding model: ${error.message}`);
        this.available = false;
        this.model = null;
        return null;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  /**
   * Generate embedding for a single text.
   * Returns a Float32Array of 384 dimensions, or null if embedding is unavailable.
   */
  async embed(text: string): Promise<Float32Array | null> {
    const model = await this.getModel();
    if (!model) return null;

    try {
      const vector = await model.queryEmbed(text);
      return new Float32Array(vector);
    } catch (error: any) {
      logger.error(`❌ Embedding generation failed: ${error.message}`);
      return null;
    }
  }

  /**
   * Generate embeddings for multiple texts in batch.
   * Returns an array of Float32Arrays, or null if embedding is unavailable.
   */
  async embedBatch(texts: string[]): Promise<Float32Array[] | null> {
    if (texts.length === 0) return [];

    const model = await this.getModel();
    if (!model) return null;

    try {
      const results: Float32Array[] = [];

      for await (const batch of model.embed(texts)) {
        for (const vector of batch) {
          results.push(new Float32Array(vector));
        }
      }

      return results;
    } catch (error: any) {
      logger.error(`❌ Batch embedding generation failed: ${error.message}`);
      return null;
    }
  }

  /**
   * Check if the embedding service is available
   */
  isAvailable(): boolean {
    return this.available;
  }

  /**
   * Get the embedding dimension for the current model
   */
  getDimension(): number {
    return DEFAULT_DIM;
  }
}

export const embeddingService = new EmbeddingService();
