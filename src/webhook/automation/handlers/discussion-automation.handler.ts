/**
 * Discussion automation (Phase 3 stub).
 * When a discussion or discussion_comment is created and references an issue, optionally start auto-planning.
 */

import { logger } from '../../../utils/logger.js';
import { projectService } from '../../../services/project.service.js';
import { getWorkspaceAutomationConfig } from '../workspace-config.js';
import { maybeStartAutoPlanning } from '../issue-automation.js';

/** Extract first issue reference from text (e.g. #123 or owner/repo#123). */
function extractIssueNumber(repo: string, text: string): number | null {
  if (!text?.trim()) return null;
  const sharpMatch = text.match(/#(\d+)/);
  if (sharpMatch) return parseInt(sharpMatch[1], 10);
  return null;
}

async function resolveWorkspacePath(repo: string, workspacePath?: string): Promise<string | undefined> {
  if (workspacePath?.trim()) return workspacePath;
  const project = await projectService.getProjectByGithubRepo(repo);
  return project?.project.workspacePath ?? undefined;
}

/**
 * Handle discussion or discussion_comment payload. When autoDiscoverFromDiscussion is enabled and body references an issue, start planning.
 */
export async function handleDiscussionAutoDiscover(
  payload: unknown,
  workspacePath?: string
): Promise<void> {
  const pl = payload as {
    action?: string;
    repository?: { full_name?: string };
    discussion?: { number?: number; body?: string; title?: string };
    comment?: { body?: string };
  };
  const repo = pl.repository?.full_name ?? null;
  if (!repo) return;

  const body = pl.comment?.body ?? pl.discussion?.body ?? pl.discussion?.title ?? '';
  const issueNum = extractIssueNumber(repo, body);
  if (issueNum == null) return;

  const resolvedWorkspace = await resolveWorkspacePath(repo, workspacePath);
  if (!resolvedWorkspace) return;

  const config = await getWorkspaceAutomationConfig(resolvedWorkspace);
  if (!config.autoDiscoverFromDiscussion) return;

  logger.info('Discussion auto-discover: starting planning for referenced issue', { repo, issueNum });
  await maybeStartAutoPlanning(repo, issueNum, { title: '', body: '', number: issueNum }, resolvedWorkspace);
}
