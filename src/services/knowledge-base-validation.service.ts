/**
 * Knowledge Base Validation Service
 * Builds context (KB + codebase), runs agent(s) to validate/clean the KB,
 * parses structured output and applies deletes/updates (with optional dry-run).
 */

import { container } from '../container.js';
import { knowledgeBaseService } from './knowledge-base.service.js';
import { analyzeCodebase } from './codebase-analysis.service.js';
import { logger } from '../utils/logger.js';

export interface KBValidationContext {
  kbDump: string;
  codebaseSummary: string;
  entryCount: number;
}

export interface KBValidationUpdate {
  id: string;
  content?: Record<string, unknown>;
  metadata?: Record<string, unknown> | null;
  contentType?: string;
}

export interface KBValidationResult {
  deletes: string[];
  updates: KBValidationUpdate[];
  /** Pairs of entry IDs to merge: [keepId, removeId]; removeId will be deleted. */
  mergeDuplicates: [string, string][];
}

export interface KBValidationApplyResult {
  deleted: string[];
  updated: string[];
  errors: Array<{ id: string; action: 'delete' | 'update'; error: string }>;
}

const VALIDATION_PROMPT = `You are a knowledge base curator. You will be given:
1. A dump of the current knowledge base entries (id, type, content preview, created).
2. A short codebase summary (language, framework, structure).

Your task: Identify entries that are stale, wrong, or duplicate relative to the current codebase and to each other.

Respond with a single JSON object only (no markdown, no explanation). Use this exact shape:
{
  "deletes": ["entry-id-1", "entry-id-2"],
  "updates": [
    { "id": "entry-id", "content": { ... }, "metadata": { ... }, "contentType": "decision" }
  ],
  "mergeDuplicates": [["keep-this-id", "remove-duplicate-id"], ["keep-id-2", "remove-id-2"]]
}

Rules:
- "deletes": entry IDs to remove (stale, wrong, or redundant).
- "updates": partial updates; only include fields that need to change. "content" and "metadata" are merged with existing.
- "mergeDuplicates": pairs [keepId, removeId]; the second entry will be deleted (add removeId to deletes if you also list it).
- Only use entry IDs that appear in the dump. If unsure, leave the array empty.
- Prefer deleting over updating when the entry is entirely wrong or duplicate.
- Return only the JSON object, no other text.`;

export async function buildValidationContext(workspacePath: string): Promise<KBValidationContext> {
  const entries = await knowledgeBaseService.getEntriesByProject(workspacePath);
  const lines = entries.map((e) => {
    const contentStr = typeof e.content === 'string' ? e.content : JSON.stringify(e.content);
    const contentPreview = contentStr.slice(0, 300);
    return `- id: ${e.id} | type: ${e.contentType} | created: ${e.createdAt.toISOString()} | content: ${contentPreview}${contentPreview.length >= 300 ? '...' : ''}`;
  });
  const kbDump = lines.length ? lines.join('\n') : '(no entries)';

  let codebaseSummary: string;
  try {
    const analysis = await analyzeCodebase(workspacePath);
    const parts: string[] = [];
    if (analysis.framework) parts.push(`Framework: ${analysis.framework}`);
    if (analysis.primaryLanguage !== 'unknown') parts.push(`Language: ${analysis.primaryLanguage}`);
    if (analysis.packageManager !== 'unknown') parts.push(`Package manager: ${analysis.packageManager}`);
    if (analysis.structure.length) parts.push(`Structure: ${analysis.structure.slice(0, 15).join(', ')}`);
    codebaseSummary = parts.length ? parts.join('; ') : 'Unknown';
  } catch {
    codebaseSummary = 'Analysis unavailable';
  }

  return { kbDump, codebaseSummary, entryCount: entries.length };
}

export function getValidationPrompt(context: KBValidationContext): string {
  return `${VALIDATION_PROMPT}

=== KNOWLEDGE BASE DUMP (${context.entryCount} entries) ===
${context.kbDump}
=== END DUMP ===

=== CODEBASE SUMMARY ===
${context.codebaseSummary}
=== END SUMMARY ===

Output the JSON object only:`;
}

/**
 * Extract a JSON object from agent response (handles ```json ... ``` or raw JSON).
 */
export function parseValidationOutput(text: string): KBValidationResult | null {
  const trimmed = text.trim();
  const jsonBlock = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = jsonBlock ? jsonBlock[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(raw) as {
      deletes?: string[];
      updates?: Array<{ id: string; content?: Record<string, unknown>; metadata?: Record<string, unknown> | null; contentType?: string }>;
      mergeDuplicates?: [string, string][] | Array<string[]>;
    };
    const deletes = Array.isArray(parsed.deletes) ? parsed.deletes : [];
    const updates = Array.isArray(parsed.updates) ? parsed.updates : [];
    let mergeDuplicates: [string, string][] = [];
    if (Array.isArray(parsed.mergeDuplicates)) {
      mergeDuplicates = parsed.mergeDuplicates
        .filter((p): p is [string, string] => Array.isArray(p) && p.length >= 2)
        .map((p) => [String(p[0]), String(p[1])]);
    }
    return { deletes, updates, mergeDuplicates };
  } catch {
    return null;
  }
}

/**
 * Merge multiple model results: union of deletes, union of updates (last write wins per id).
 * For mergeDuplicates, union pairs (dedupe by removeId).
 */
export function mergeValidationResults(results: KBValidationResult[]): KBValidationResult {
  const deletesSet = new Set<string>();
  const updatesMap = new Map<string, KBValidationUpdate>();
  const mergeSet = new Set<string>();

  for (const r of results) {
    r.deletes.forEach((id) => deletesSet.add(id));
    r.updates.forEach((u) => updatesMap.set(u.id, u));
    r.mergeDuplicates.forEach(([keep, remove]) => {
      deletesSet.add(remove);
      mergeSet.add(remove);
    });
  }

  const mergeDuplicates: [string, string][] = [];
  for (const r of results) {
    for (const [keep, remove] of r.mergeDuplicates) {
      if (mergeSet.has(remove)) mergeDuplicates.push([keep, remove]);
    }
  }

  return {
    deletes: Array.from(deletesSet),
    updates: Array.from(updatesMap.values()),
    mergeDuplicates,
  };
}

/**
 * Apply validation result: delete entries, then update. mergeDuplicates already list removeIds in deletes.
 */
export async function applyValidationResult(
  workspacePath: string,
  result: KBValidationResult,
  dryRun: boolean
): Promise<KBValidationApplyResult> {
  const applied: KBValidationApplyResult = { deleted: [], updated: [], errors: [] };

  if (dryRun) {
    applied.deleted = [...result.deletes];
    applied.updated = result.updates.map((u) => u.id);
    return applied;
  }

  for (const id of result.deletes) {
    try {
      await knowledgeBaseService.deleteEntry(workspacePath, id);
      applied.deleted.push(id);
    } catch (err) {
      applied.errors.push({ id, action: 'delete', error: (err as Error).message });
    }
  }

  for (const u of result.updates) {
    try {
      const updated = await knowledgeBaseService.updateEntry(workspacePath, u.id, {
        content: u.content,
        metadata: u.metadata,
        contentType: u.contentType as 'api' | 'component' | 'test' | 'decision' | 'documentation' | 'other' | undefined,
      });
      if (updated) {
        applied.updated.push(u.id);
      } else {
        applied.errors.push({ id: u.id, action: 'update', error: 'Entry not found' });
      }
    } catch (err) {
      applied.errors.push({ id: u.id, action: 'update', error: (err as Error).message });
    }
  }

  return applied;
}

/**
 * Run validation with one or more models; merge results then apply.
 */
export async function runKBValidation(params: {
  workspacePath: string;
  modelPool: string[];
  maxModels?: number;
  dryRun: boolean;
  onProgress?: (msg: string) => void;
}): Promise<{
  context: KBValidationContext;
  merged: KBValidationResult;
  applyResult: KBValidationApplyResult;
  rawResponses: string[];
}> {
  const { workspacePath, modelPool, maxModels = 1, dryRun, onProgress = () => {} } = params;
  const pool = modelPool.length ? modelPool : [container.config.model || 'auto'];
  const selected = pool.slice(0, Math.max(1, maxModels));

  const context = await buildValidationContext(workspacePath);
  const prompt = getValidationPrompt(context);

  const rawResponses: string[] = [];
  const results: KBValidationResult[] = [];

  for (const model of selected) {
    onProgress(`Running validation with model: ${model}`);
    try {
      const response = await container.agentProcess.spawnAgentAndCollectResponse(
        prompt,
        workspacePath,
        { mode: 'ask', timeout: 120_000, model }
      );
      const text = (response ?? '').trim();
      rawResponses.push(text);
      const parsed = parseValidationOutput(text);
      if (parsed) results.push(parsed);
      else onProgress(`  Could not parse JSON from model ${model}`);
    } catch (err) {
      onProgress(`  Error with model ${model}: ${(err as Error).message}`);
      logger.warn(`KB validation agent error (${model}):`, err);
    }
  }

  const merged = results.length ? mergeValidationResults(results) : { deletes: [], updates: [], mergeDuplicates: [] };
  const applyResult = await applyValidationResult(workspacePath, merged, dryRun);

  return { context, merged, applyResult, rawResponses };
}
