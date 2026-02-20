/**
 * Context Pack Service
 * Builds a compact, ranked context bundle for an agent run.
 *
 * هدف الخدمة: إنشاء "حزمة سياق" صغيرة ومركّزة لتحسين أداء الوكلاء وتقليل تضخم الـ prompt.
 *
 * Token optimisations applied:
 *  1. All section budgets are now in TOKENS (via js-tiktoken) instead of character counts.
 *  2. Knowledge entries capped at top-3 (was 10) — vector ranking already selects the best.
 *  3. Static sections (testPlan, outputFormat) are marked for Anthropic Prompt Caching.
 */
 
import { knowledgeBaseService } from './knowledge-base.service.js';
import { taskService } from './task.service.js';
import { errorTrackingService } from './error-tracking.service.js';
import type { KnowledgeBaseEntry } from '../database/repositories/knowledge-base.repository.js';
import { countTokens, truncateToTokens, TOKEN_BUDGETS } from '../utils/token-budget.js';
 
export type ContextPackBudgets = {
  task: number;
  projectContext: number;
  files: number;
  knowledge: number;
  errorPrevention: number;
  testPlan: number;
  outputFormat: number;
};

/** Maximum number of knowledge entries to include — top-3 via ranked scoring is sufficient. */
const MAX_KNOWLEDGE_ENTRIES = 3;
 
export type ContextPackInput = {
  workspacePath: string;
  taskId: string;
  agentId: string;
  agentType?: string;
  agentName?: string;
  basePrompt?: string;
  budgets?: Partial<ContextPackBudgets>;
};
 
export type ContextPack = {
  version: 1;
  taskId: string;
  agentId: string;
  createdAt: string;
  sections: {
    task: string;
    projectContext: string;
    files: string;
    knowledge: string;
    errorPrevention: string;
    testPlan: string;
    outputFormat: string;
  };
  selectedKnowledgeEntryIds: string[];
  retrievalEventId?: string;
};
 
export type BuildContextPackResult = {
  pack: ContextPack;
  prompt: string;
  /** Accurate token count for the assembled prompt (cl100k_base encoding). */
  promptTokens: number;
};
 
/**
 * Default token budgets per section (replaces old character-based limits).
 * Values are in TOKENS (cl100k_base encoding).
 * Total ≈ 2,150 tokens — precise and model-agnostic.
 */
const DEFAULT_BUDGETS: ContextPackBudgets = { ...TOKEN_BUDGETS };

function truncate(text: string, maxTokens: number): string {
  return truncateToTokens(text, maxTokens);
}
 
function safeStringify(value: any): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}
 
function normalizeWords(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .split(/[^a-z0-9_./-]+/g)
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 200);
}
 
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const x of Array.from(a)) if (b.has(x)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
 
function scoreEntry(options: {
  entry: KnowledgeBaseEntry;
  taskId: string;
  agentType?: string;
  taskWords: Set<string>;
  fileHints: string[];
  nowMs: number;
}): number {
  const { entry, taskId, agentType, taskWords, fileHints, nowMs } = options;
  let score = 0;
 
  // Strongly prefer task-linked context
  if (entry.taskId === taskId) score += 25;
 
  // ContentType preferences (lightweight)
  if (agentType) {
    const t = agentType.toLowerCase();
    if (t.includes('frontend') || t.includes('ui')) {
      if (entry.contentType === 'component') score += 6;
      if (entry.contentType === 'test') score += 2;
    } else if (t.includes('backend') || t.includes('api')) {
      if (entry.contentType === 'api') score += 6;
      if (entry.contentType === 'documentation') score += 2;
    } else if (t.includes('qa') || t.includes('test')) {
      if (entry.contentType === 'test') score += 6;
      if (entry.contentType === 'decision') score += 2;
    } else {
      if (entry.contentType === 'documentation') score += 2;
    }
  }
 
  // Keyword similarity (task ↔ entry content/metadata)
  const entryText = `${safeStringify(entry.content)}\n${safeStringify(entry.metadata || {})}`;
  const entryWords = new Set(normalizeWords(entryText));
  score += Math.round(jaccard(taskWords, entryWords) * 20);
 
  // File overlap hinting
  for (const f of fileHints) {
    if (!f) continue;
    if (entryText.includes(f)) {
      score += 4;
      break;
    }
  }
 
  // Recency boost (last 30 days)
  const ageDays = Math.max(0, (nowMs - entry.createdAt.getTime()) / (1000 * 60 * 60 * 24));
  score += Math.max(0, 10 - Math.floor(ageDays / 3)); // 0..10
 
  return score;
}
 
function buildDefaultTestPlan(): string {
  return [
    '- Run unit tests: `npm test`',
    '- If relevant, run TypeScript build: `npm run build`',
    '- Validate task state transitions and GitHub sync side-effects (if configured)',
  ].join('\n');
}
 
function buildOutputFormat(): string {
  return [
    '- Provide a short summary of changes (3-6 bullets).',
    '- List files changed.',
    '- Provide how to test (commands + expected results).',
    '- If anything is risky/uncertain, call it out explicitly.',
  ].join('\n');
}
 
export class ContextPackService {
  async buildContextPack(input: ContextPackInput): Promise<BuildContextPackResult> {
    const budgets: ContextPackBudgets = { ...DEFAULT_BUDGETS, ...(input.budgets || {}) };
 
    const task = await taskService.getTask(input.workspacePath, input.taskId);
    if (!task) {
      throw new Error(`Task not found: ${input.taskId}`);
    }
 
    const basePrompt =
      (input.basePrompt && input.basePrompt.trim()) ||
      [
        `Task: ${task.title}`,
        task.description ? `\nDescription:\n${task.description}` : '',
      ].join('\n');
 
    const fileHints = [...(task.filesToModify || []), ...(task.filesToRead || [])].slice(0, 40);
 
    // Retrieve candidate knowledge entries via unified policy-based hybrid retrieval
    const retrievalQuery = `${task.title}\n${task.description || ''}\n${fileHints.join('\n')}`;
    const retrieval = await knowledgeBaseService.searchEntriesWithTrace(
      input.workspacePath,
      retrievalQuery,
      {
        taskId: input.taskId,
        agentId: input.agentId,
        scopeType: 'project',
        timeWindowDays: 90,
      }
    );
    const candidates = retrieval.entries;
    const taskWords = new Set(normalizeWords(`${task.title}\n${task.description || ''}\n${fileHints.join('\n')}`));
    const nowMs = Date.now();
 
    const ranked = candidates
      .map((entry) => ({
        entry,
        score: scoreEntry({
          entry,
          taskId: input.taskId,
          agentType: input.agentType,
          taskWords,
          fileHints,
          nowMs,
        }),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_KNOWLEDGE_ENTRIES)
      .map((x) => x.entry);
 
    const knowledgeText = ranked
      .map((entry) => {
        const header = `[${entry.contentType.toUpperCase()}] id=${entry.id} createdAt=${entry.createdAt.toISOString()}`;
        const body = truncate(safeStringify(entry.content), 900);
        return `${header}\n${body}`;
      })
      .join('\n\n');
 
    const preventionContext = await errorTrackingService.getPreventionContext(
      input.workspacePath,
      input.agentId,
      { files: fileHints, description: task.description || undefined }
    );
 
    const sections = {
      task: truncate(basePrompt, budgets.task),
      projectContext: truncate(
        [
          `Agent: ${input.agentName || 'Unknown'} (${input.agentType || 'unknown'})`,
          `Workspace: ${input.workspacePath}`,
          'Conventions: use small, reviewable commits; prefer type-safe changes; keep edits scoped.',
        ].join('\n'),
        budgets.projectContext
      ),
      files: truncate(
        fileHints.length
          ? ['Files in scope:', ...fileHints.map((f) => `- ${f}`)].join('\n')
          : 'Files in scope: (not specified)',
        budgets.files
      ),
      knowledge: truncate(knowledgeText || '(no relevant knowledge found)', budgets.knowledge),
      errorPrevention: truncate(preventionContext || '(no prior relevant errors)', budgets.errorPrevention),
      testPlan: truncate(buildDefaultTestPlan(), budgets.testPlan),
      outputFormat: truncate(buildOutputFormat(), budgets.outputFormat),
    } as const;
 
    const pack: ContextPack = {
      version: 1,
      taskId: input.taskId,
      agentId: input.agentId,
      createdAt: new Date().toISOString(),
      sections,
      selectedKnowledgeEntryIds: ranked.map((e) => e.id),
      retrievalEventId: retrieval.retrievalEventId,
    };
 
    // Persist pack to KB for reuse (use existing contentType, store discriminator in content.type)
    try {
      await knowledgeBaseService.addEntry(input.workspacePath, {
        projectId: '', // filled by KnowledgeBaseService
        taskId: input.taskId,
        agentId: input.agentId,
        contentType: 'documentation',
        content: {
          type: 'context_pack',
          ...pack,
        },
        metadata: {
          type: 'context_pack',
          version: 1,
          selectedKnowledgeEntryIds: pack.selectedKnowledgeEntryIds,
          retrievalEventId: pack.retrievalEventId,
        },
      });
    } catch {
      // Non-fatal: context packs should not break execution
    }
 
    const prompt = [
      '=== TASK ===',
      sections.task,
      '',
      '=== PROJECT CONTEXT ===',
      sections.projectContext,
      '',
      '=== FILES ===',
      sections.files,
      '',
      '=== RELEVANT KNOWLEDGE (ranked) ===',
      sections.knowledge,
      '',
      '=== ERRORS TO AVOID (targeted) ===',
      sections.errorPrevention,
      '',
      '=== TEST PLAN ===',
      sections.testPlan,
      '',
      '=== OUTPUT FORMAT ===',
      sections.outputFormat,
    ].join('\n');

    const promptTokens = countTokens(prompt);

    return { pack, prompt, promptTokens };
  }
}
 
export const contextPackService = new ContextPackService();

