/**
 * Path utility functions
 */

import { join } from 'path';

/**
 * Generate a unique key for issue mapping
 */
export function getIssueKey(repo: string, issueNum: number): string {
  return `${repo}#${issueNum}`;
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
