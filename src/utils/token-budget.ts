/**
 * Token Budget Utility
 * Accurate token counting using js-tiktoken (cl100k_base — compatible with GPT-4 / Claude approximation).
 * Replaces character-length heuristics throughout context-pack and prompt builders.
 *
 * Rule of thumb: 1 token ≈ 4 chars for English prose, ≈ 1-2 chars for code.
 * Using actual token counts prevents both under-utilisation and over-runs.
 */

import { getEncoding, type Tiktoken } from 'js-tiktoken';

let _enc: Tiktoken | null = null;

function getEncoder(): Tiktoken {
  if (!_enc) {
    // cl100k_base is used by GPT-4, text-embedding-3, and is a close proxy for Claude.
    _enc = getEncoding('cl100k_base');
  }
  return _enc;
}

/**
 * Count tokens in a string.
 */
export function countTokens(text: string): number {
  if (!text) return 0;
  try {
    return getEncoder().encode(text).length;
  } catch {
    // Fallback: rough char-based estimate (4 chars ≈ 1 token)
    return Math.ceil(text.length / 4);
  }
}

/**
 * Truncate text to fit within a token budget.
 * Returns the original string if already within budget.
 */
export function truncateToTokens(text: string, maxTokens: number): string {
  if (!text) return '';
  try {
    const enc = getEncoder();
    const encoded = enc.encode(text);
    if (encoded.length <= maxTokens) return text;

    const sliced = encoded.slice(0, maxTokens);
    // enc.decode returns the decoded string directly in js-tiktoken
    return (enc.decode(sliced) as unknown as string) + '…';
  } catch {
    // Fallback: char-based truncation
    const charLimit = maxTokens * 4;
    return text.length > charLimit ? `${text.slice(0, charLimit - 1)}…` : text;
  }
}

/**
 * Token budgets for each context-pack section.
 * These replace the old character-based DEFAULT_BUDGETS.
 *
 * Total: ~3,000 tokens (fits comfortably within 4k context window for smaller models,
 * and leaves ample room for the model's own reasoning in larger models).
 */
export const TOKEN_BUDGETS = {
  task: 400,           // Task title + description
  projectContext: 200, // Agent name, workspace, conventions
  files: 150,          // File list
  knowledge: 800,      // Top-ranked KB entries (was 4500 chars / ~1125 tokens, now capped)
  errorPrevention: 400, // Past errors to avoid
  testPlan: 100,       // Test commands
  outputFormat: 100,   // Output format instructions
} as const;

export type TokenBudgetKey = keyof typeof TOKEN_BUDGETS;

/**
 * Total token budget for a full context pack.
 */
export const TOTAL_CONTEXT_PACK_TOKENS = Object.values(TOKEN_BUDGETS).reduce((a, b) => a + b, 0);

/**
 * Static prompt sections that never change between calls — good candidates for
 * Anthropic Prompt Caching (marked with cache_control: { type: "ephemeral" }).
 *
 * These account for ~200-300 tokens that are currently re-billed on every request.
 */
export const STATIC_PROMPT_SECTIONS = [
  'testPlan',
  'outputFormat',
  'projectContext',
] as const satisfies ReadonlyArray<TokenBudgetKey>;
