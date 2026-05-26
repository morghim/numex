/**
 * Scheduled automation (Phase 3 stub).
 * Can be invoked by cron, Temporal schedule, or API. Placeholder for nightly planning refresh, stale PR re-review, etc.
 */

import { logger } from '../../utils/logger.js';
import { getWorkspaceAutomationConfig } from './workspace-config.js';

export interface ScheduledAutomationOptions {
  /** Workspace path to run for (optional; when absent, no workspace-specific automations run). */
  workspacePath?: string;
  /** Kind of run: 'nightly' | 'hourly' | 'manual'. */
  kind?: 'nightly' | 'hourly' | 'manual';
}

/**
 * Run scheduled automation for a workspace. Stub: logs and returns; extend to trigger backlog refresh, re-review stale PRs, etc.
 */
export async function runScheduledAutomation(
  options: ScheduledAutomationOptions
): Promise<{ ran: boolean; message: string }> {
  const { workspacePath, kind = 'manual' } = options;
  if (!workspacePath?.trim()) {
    logger.info('Scheduled automation: no workspace path, skipping');
    return { ran: false, message: 'No workspace path' };
  }

  const config = await getWorkspaceAutomationConfig(workspacePath);
  logger.info('Scheduled automation placeholder', {
    workspacePath,
    kind,
    autoPlanOnIssueOpen: config.autoPlanOnIssueOpen,
    autoReviewOnPR: config.autoReviewOnPR,
  });

  // Phase 3 extension: e.g. list open issues without plan and run planning, or list PRs without review and run review
  return { ran: true, message: `Scheduled automation (${kind}) placeholder executed for workspace` };
}
