/**
 * Path utility functions
 */

import { join } from 'path';

/**
 * Generate a unique key for issue mapping (legacy — not workspace-scoped).
 */
export function getIssueKey(repo: string, issueNum: number): string {
  return `${repo}#${issueNum}`;
}

/**
 * Generate a workspace-scoped session key.
 * This prevents session ID reuse across different agent types/workspaces,
 * which was causing agents to load conversation history from unrelated workspaces
 * and escape their sandbox.
 */
export function getSessionKey(repo: string, issueNum: number, workspacePath?: string): string {
  if (!workspacePath) {
    // Fallback to legacy key when no workspace is specified
    return getIssueKey(repo, issueNum);
  }
  // Use the workspace directory name as the scope (avoids overly long keys)
  const workspaceDir = workspacePath.split('/').pop() || workspacePath;
  return `${repo}#${issueNum}#${workspaceDir}`;
}

/**
 * Generate snapshot workspace name
 */
export function generateSnapshotName(repo: string, issueNum: number, sessionId: string): string {
  return `${repo.replace('/', '_')}_issue${issueNum}_${sessionId.slice(0, 8)}`;
}

/**
 * Get snapshot workspace path
 */
export function getSnapshotPath(snapshotsDir: string, repo: string, issueNum: number, sessionId: string): string {
  const snapshotName = generateSnapshotName(repo, issueNum, sessionId);
  return join(snapshotsDir, snapshotName);
}
