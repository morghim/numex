/**
 * Reranker utilities
 * Stub implementation: returns items in original order. Replace with Cohere/Jina API for production.
 */

export type RerankResult<T> = { item: T; index: number; score?: number }[];

/**
 * Rerank items by relevance to query. Stub: returns same order; integrate Cohere Rerank API for real use.
 */
export function rerankStub<T>(query: string, items: T[], _topK?: number): RerankResult<T> {
  return items.map((item, index) => ({ item, index }));
}
