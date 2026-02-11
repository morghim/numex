/**
 * Activity Wrappers
 * Thin wrappers around Temporal activity functions for direct use in webhook handlers.
 * Activities are regular async functions that can be called directly or via Temporal workflows.
 */

/**
 * Resolve a snapshot workspace for an issue.
 */
export async function resolveSnapshotWorkspaceForIssue(repo: string, issueNum: number, workspacePathOverride?: string): Promise<{
  workspacePath: string;
  sessionId: string | null;
  cleanupWorkspace: boolean;
}> {
  const { resolveSnapshotWorkspaceForIssueActivity } = await import('../../temporal/activities/file.activities.js');
  return resolveSnapshotWorkspaceForIssueActivity(repo, issueNum, workspacePathOverride);
}

/**
 * Run allowlisted checks (build, lint, tests).
 */
export async function runAllowlistedChecks(input: {
  cwd: string;
  mode: 'check' | 'tests-default' | 'tests-full';
  timeoutMs: number;
}): Promise<{ ok: boolean; steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> }> {
  const { runBuildChecksActivity } = await import('../../temporal/activities/build.activities.js');
  return runBuildChecksActivity({ workspacePath: input.cwd, mode: input.mode, timeoutMs: input.timeoutMs });
}

/**
 * Create a PR checkout snapshot (worktree).
 */
export async function createPRCheckoutSnapshot(repo: string, prNumber: number, workspacePath?: string): Promise<string> {
  const { createPRCheckoutWorktreeActivity } = await import('../../temporal/activities/github.activities.js');
  return createPRCheckoutWorktreeActivity(repo, prNumber, workspacePath);
}

/**
 * Get PR diff line map.
 */
export async function getPRDiffLineMap(repo: string, prNumber: number): Promise<Map<string, Set<number>>> {
  const { getPRDiffLineMapActivity } = await import('../../temporal/activities/github.activities.js');
  return getPRDiffLineMapActivity(repo, prNumber);
}

/**
 * Get PR files summary.
 */
export async function getPRFilesSummary(repo: string, prNumber: number): Promise<{
  totalFiles: number;
  totalAdditions: number;
  totalDeletions: number;
  files: Array<{ filename: string; additions: number; deletions: number; status: string }>;
}> {
  const { getPRFilesSummaryActivity } = await import('../../temporal/activities/github.activities.js');
  return getPRFilesSummaryActivity(repo, prNumber);
}

/**
 * Get issue details for prompt.
 */
export async function getIssueDetailsForPrompt(repo: string, issueNumber: number): Promise<{ title: string; body: string; url?: string }> {
  const { getIssueDetailsForPromptActivity } = await import('../../temporal/activities/github.activities.js');
  return getIssueDetailsForPromptActivity(repo, issueNumber);
}

/**
 * Get PR details for prompt.
 */
export async function getPRDetailsForPrompt(repo: string, prNumber: number): Promise<{ title: string; body: string; url?: string }> {
  const { getPRDetailsActivity } = await import('../../temporal/activities/github.activities.js');
  return getPRDetailsActivity(repo, prNumber);
}
