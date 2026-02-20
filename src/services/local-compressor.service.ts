/**
 * Local Compressor Service
 * Uses a small local model (e.g. Ollama) to summarize long context (issue body, PR diff)
 * before sending to the main agent, reducing token usage while preserving key info.
 */

import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { countTokens } from '../utils/token-budget.js';

const DEFAULT_MAX_SUMMARY_TOKENS = 800;
const REQUEST_TIMEOUT_MS = 30_000;

export interface CompressOptions {
  /** Max tokens for the summary output (default 800). */
  maxSummaryTokens?: number;
  /** System instruction for the summarizer. */
  systemPrompt?: string;
}

const DEFAULT_SYSTEM_PROMPT = `You are a summarizer. Output a concise summary that preserves:
- The main goal or request
- Any constraints, requirements, or acceptance criteria
- Open questions or unknowns
Use short bullets; no code unless a tiny snippet is essential. Stay under the requested token limit.`;

/**
 * Call local model (Ollama-compatible / OpenAI-compatible) to summarize long text.
 * Returns summarized text on success, or original text if disabled, URL missing, or on error.
 */
export async function compressLongContext(
  longText: string,
  options: CompressOptions = {}
): Promise<{ text: string; compressed: boolean; originalTokens: number; summaryTokens: number }> {
  const url = config.compressorModelUrl?.trim();
  const originalTokens = countTokens(longText);
  const maxSummaryTokens = options.maxSummaryTokens ?? DEFAULT_MAX_SUMMARY_TOKENS;
  const systemPrompt = options.systemPrompt ?? DEFAULT_SYSTEM_PROMPT;

  if (!url) {
    return { text: longText, compressed: false, originalTokens, summaryTokens: originalTokens };
  }

  const truncatedForPrompt = longText.length > 120_000 ? longText.slice(0, 120_000) + '\n\n[... truncated for summarizer ...]' : longText;

  try {
    const response = await fetch(`${url.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3.2', // Ollama default; server may ignore if single model
        max_tokens: maxSummaryTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Summarize the following in at most ${Math.ceil(maxSummaryTokens / 4)} bullets, preserving goal, constraints, and open questions:\n\n${truncatedForPrompt}` },
        ],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      logger.warn(`Local compressor returned ${response.status}, using original text`);
      return { text: longText, compressed: false, originalTokens, summaryTokens: originalTokens };
    }

    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return { text: longText, compressed: false, originalTokens, summaryTokens: originalTokens };
    }

    const summaryTokens = countTokens(content);
    logger.info(`Local compressor: ${originalTokens} -> ${summaryTokens} tokens`);
    return { text: content, compressed: true, originalTokens, summaryTokens };
  } catch (err) {
    logger.warn('Local compressor failed, using original text', { err });
    return { text: longText, compressed: false, originalTokens, summaryTokens: originalTokens };
  }
}

/**
 * Decide if we should compress: e.g. when input exceeds a token threshold.
 */
export function shouldCompress(text: string, thresholdTokens: number = 2000): boolean {
  if (!config.compressorModelUrl?.trim()) return false;
  return countTokens(text) > thresholdTokens;
}
