/**
 * Response Cache Service
 * In-memory cache keyed by prompt hash to avoid re-calling the model for identical/near-identical prompts.
 * For full semantic cache (embedding similarity), add a DB table with embedding column and vector search.
 */

import { createHash } from 'crypto';
import { logger } from '../utils/logger.js';

const cache = new Map<string, { response: string; cachedAt: number }>();
const DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ENTRIES = 500;

function hashPrompt(prompt: string): string {
  return createHash('sha256').update(prompt).digest('hex').slice(0, 32);
}

export interface ResponseCacheOptions {
  ttlMs?: number;
  stage?: string;
}

/**
 * Get cached response for a prompt, if any and not expired.
 */
export function getCachedResponse(prompt: string, options?: ResponseCacheOptions): string | null {
  const key = hashPrompt(prompt);
  const entry = cache.get(key);
  if (!entry) return null;
  const ttl = options?.ttlMs ?? DEFAULT_TTL_MS;
  if (Date.now() - entry.cachedAt > ttl) {
    cache.delete(key);
    return null;
  }
  logger.info(`📦 Response cache hit (stage=${options?.stage ?? 'n/a'})`);
  return entry.response;
}

/**
 * Store response for a prompt.
 */
export function setCachedResponse(prompt: string, response: string, options?: ResponseCacheOptions): void {
  if (cache.size >= MAX_ENTRIES) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].cachedAt - b[1].cachedAt)[0];
    if (oldest) cache.delete(oldest[0]);
  }
  const key = hashPrompt(prompt);
  cache.set(key, { response, cachedAt: Date.now() });
}

/**
 * Clear cache (e.g. for tests).
 */
export function clearResponseCache(): void {
  cache.clear();
}
