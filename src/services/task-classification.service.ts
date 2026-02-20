/**
 * Task Classification Service
 * Heuristic classification of tasks to drive dynamic prompt assembly:
 * which sections to include and suggested token budget.
 */

import type { Task } from '../database/repositories/task.repository.js';

export type TaskType = 'plan' | 'implement' | 'refactor' | 'fix' | 'review' | 'test' | 'unknown';

export interface ContextNeeds {
  includeKnowledge: boolean;
  includeErrorPrevention: boolean;
  includeRules: boolean;
  includeSkills: boolean;
  taskType: TaskType;
  /** Suggested max prompt tokens for this task (optional; caller can enforce). */
  suggestedMaxPromptTokens?: number;
  /** Max file paths to include in context. */
  fileListMax: number;
}

const DEFAULT_MAX_PROMPT_TOKENS = 6000;
const SMALL_TASK_MAX_TOKENS = 4000;
const LARGE_TASK_MAX_TOKENS = 8000;

function normalize(s: string): string {
  return (s ?? '').toLowerCase().trim();
}

function hasWord(text: string, words: string[]): boolean {
  const t = normalize(text);
  return words.some((w) => t.includes(w));
}

/**
 * Classify task from title, description, file hints, and optional trigger command.
 */
export function classifyTask(
  task: Pick<Task, 'title' | 'description' | 'filesToModify' | 'filesToRead'>,
  triggerCommand?: string
): ContextNeeds {
  const title = task.title ?? '';
  const desc = task.description ?? '';
  const combined = `${title} ${desc}`;
  const fileCount = (task.filesToModify?.length ?? 0) + (task.filesToRead?.length ?? 0);

  let taskType: TaskType = 'unknown';
  if (triggerCommand === '/plan' || hasWord(combined, ['plan', 'design', 'scope'])) taskType = 'plan';
  else if (hasWord(combined, ['refactor', 'cleanup', 'reorganize'])) taskType = 'refactor';
  else if (hasWord(combined, ['fix', 'bug', 'patch', 'resolve'])) taskType = 'fix';
  else if (hasWord(combined, ['review', 'audit'])) taskType = 'review';
  else if (hasWord(combined, ['test', 'spec', 'coverage'])) taskType = 'test';
  else if (hasWord(combined, ['implement', 'add', 'feature', 'create'])) taskType = 'implement';

  const isSimple = fileCount <= 2 && (taskType === 'fix' || taskType === 'refactor');
  const isReviewOrTest = taskType === 'review' || taskType === 'test';

  const includeKnowledge = !isReviewOrTest;
  const includeErrorPrevention = taskType === 'implement' || taskType === 'fix';
  const includeRules = true;
  const includeSkills = true;
  const fileListMax = isSimple ? 5 : fileCount > 10 ? 15 : 10;
  const suggestedMaxPromptTokens = isSimple ? SMALL_TASK_MAX_TOKENS : fileCount > 15 ? LARGE_TASK_MAX_TOKENS : DEFAULT_MAX_PROMPT_TOKENS;

  return {
    includeKnowledge,
    includeErrorPrevention,
    includeRules,
    includeSkills,
    taskType,
    suggestedMaxPromptTokens,
    fileListMax,
  };
}
