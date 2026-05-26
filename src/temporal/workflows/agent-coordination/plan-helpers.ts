/**
 * Agent coordination: plan and timeout helpers (deterministic, workflow-safe)
 */

import type { Task } from '../../../database/repositories/task.repository.js';

export function truncateText(text: string | null | undefined, max = 220): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

export function resolveTimeoutMs(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

export function formatTimeoutMs(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  return seconds % 60 === 0 ? `${seconds / 60} minutes` : `${seconds} seconds`;
}

export function determineIsShortTask(task: Task): boolean {
  const filesToTouch = (task.filesToModify?.length || 0) + (task.filesToRead?.length || 0);
  const hasDeps = (task.dependencies?.length || 0) + (task.blockers?.length || 0) > 0;
  const descriptionLength = task.description?.length || 0;
  return filesToTouch <= 1 && !hasDeps && descriptionLength < 500;
}

export function buildPlanLines(task: Task, isShortTask: boolean, truncate: (t: string | null | undefined, max?: number) => string): string[] {
  const lines: string[] = [];
  if (task.description) {
    lines.push(`Context: ${truncate(task.description, 240)}`);
  }
  if (task.filesToModify?.length) {
    lines.push(`Modify: ${task.filesToModify.join(', ')}`);
  }
  if (task.filesToRead?.length) {
    lines.push(`Inspect: ${task.filesToRead.join(', ')}`);
  }
  lines.push('Commit style: conventional commits, small and reviewable.');
  lines.push(isShortTask ? 'Short task: commit directly without PR.' : 'Long task: create draft PR after first commit.');
  if (task.githubIssueNumber) {
    lines.push(`Link work to issue #${task.githubIssueNumber}.`);
  }
  return lines;
}

export function formatPlan(planLines: string[]): string {
  if (!planLines.length) {
    return '- Investigate and implement according to task scope.';
  }
  return planLines.map((line) => `- ${line}`).join('\n');
}
