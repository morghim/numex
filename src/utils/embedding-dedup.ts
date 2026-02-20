/**
 * Embedding-based deduplication of prompt segments.
 * Drops segments that are too similar (cosine) to already-selected ones to save tokens.
 */

export interface DedupInput {
  /** Text of each segment */
  texts: string[];
  /** Precomputed embeddings (same order as texts); if not provided, dedup is skipped. */
  embeddings?: Float32Array[] | null;
  /** Cosine similarity threshold above which a segment is considered duplicate. Default 0.92 */
  similarityThreshold?: number;
}

/**
 * Filter segments so that no two selected segments have cosine similarity above threshold.
 * If embeddings are not provided, returns all segments in order.
 */
export function deduplicateBySimilarity(options: DedupInput): number[] {
  const { texts, embeddings, similarityThreshold = 0.92 } = options;
  if (!embeddings || embeddings.length !== texts.length) {
    return texts.map((_, i) => i);
  }

  const selected: number[] = [];
  for (let i = 0; i < texts.length; i++) {
    const vec = embeddings[i];
    if (!vec) continue;
    const isDuplicate = selected.some((j) => {
      const other = embeddings[j];
      if (!other) return false;
      return cosineSimilarity(vec, other) >= similarityThreshold;
    });
    if (!isDuplicate) selected.push(i);
  }
  return selected;
}

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
