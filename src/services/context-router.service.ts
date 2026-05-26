/**
 * Context Router (pre-agent)
 * Decides context profile (what to include, suggested token budget) before building the prompt.
 * Uses heuristic classification by default; optional small local model override for refinement.
 */

import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import type { ContextNeeds } from './task-classification.service.js';
import { classifyTask } from './task-classification.service.js';
import type { Task } from '../database/repositories/task.repository.js';

const ROUTER_TIMEOUT_MS = 10_000;

export interface RouterResult {
  contextNeeds: ContextNeeds;
  /** True if a local model was used to refine the heuristic result. */
  usedModelOverride: boolean;
}

/**
 * Optional override from a small local model: expects JSON like
 * { "needFullContext": boolean, "suggestedBudget": number (optional) }
 */
async function fetchModelOverride(
  task: Pick<Task, 'title' | 'description'>,
  heuristic: ContextNeeds
): Promise<Partial<ContextNeeds> | null> {
  const url = config.compressorModelUrl?.trim() || config.localModelBaseUrl?.trim();
  if (!url) return null;

  const prompt = `Task: ${task.title ?? ''}\n${task.description ?? ''}\n\nRespond with JSON only: {"needFullContext": boolean, "suggestedBudget": number or null}. needFullContext=true means include full knowledge/rules; suggestedBudget is max prompt tokens (e.g. 4000-8000).`;

  try {
    const baseUrl = url.replace(/\/$/, '');
    const path = baseUrl.includes('/v1') ? '/chat/completions' : '/api/chat';
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3.2',
        max_tokens: 150,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(ROUTER_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) return null;
    const parsed = JSON.parse(content) as { needFullContext?: boolean; suggestedBudget?: number | null };
    const override: Partial<ContextNeeds> = {};
    if (typeof parsed.needFullContext === 'boolean') {
      override.includeKnowledge = parsed.needFullContext;
      override.includeErrorPrevention = parsed.needFullContext;
    }
    if (typeof parsed.suggestedBudget === 'number' && parsed.suggestedBudget > 0) {
      override.suggestedMaxPromptTokens = parsed.suggestedBudget;
    }
    return Object.keys(override).length > 0 ? override : null;
  } catch {
    return null;
  }
}

/**
 * Route task to a context profile. Uses heuristic classification; optionally refines with local model when configured.
 */
export async function routeContextNeeds(
  task: Pick<Task, 'title' | 'description' | 'filesToModify' | 'filesToRead'>,
  triggerCommand?: string
): Promise<RouterResult> {
  const heuristic = classifyTask(task, triggerCommand);
  const useRouterModel = !!(
    (config.compressorModelUrl?.trim() || config.localModelBaseUrl?.trim()) &&
    process.env.CONTEXT_ROUTER_USE_MODEL === 'true'
  );

  if (!useRouterModel) {
    return { contextNeeds: heuristic, usedModelOverride: false };
  }

  const override = await fetchModelOverride(task, heuristic);
  if (!override) {
    return { contextNeeds: heuristic, usedModelOverride: false };
  }

  const merged: ContextNeeds = {
    ...heuristic,
    ...override,
  };
  logger.info('Context router applied model override', { override, taskType: merged.taskType });
  return { contextNeeds: merged, usedModelOverride: true };
}
