/**
 * Lint Workflow
 * Orchestrates lint run: resolve workspace (PR checkout or issue snapshot), run lint, cleanup, post comment
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as buildActivities from '../activities/build.activities.js';
import type * as fileActivities from '../activities/file.activities.js';

export interface LintWorkflowInput {
  repo: string;
  issueNum: number;
  workspacePath: string;
  isPR: boolean;
}

export interface LintWorkflowOutput {
  success: boolean;
  lintOk?: boolean;
  error?: string;
}

const LINT_TIMEOUT_MS = 5 * 60 * 1000;
const OUTPUT_TRUNCATE = 12000;
const BODY_TRUNCATE = 50000;

const {
  createPRCheckoutWorktreeActivity,
  createIssueCommentActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '10 minutes',
  retry: {
    maximumAttempts: 2,
    initialInterval: '5s',
  },
});

const {
  runLintActivity,
} = proxyActivities<typeof buildActivities>({
  startToCloseTimeout: '6 minutes',
  retry: {
    maximumAttempts: 1,
  },
});

const {
  resolveSnapshotWorkspaceForIssueActivity,
  cleanupWorkspaceSnapshotActivity,
} = proxyActivities<typeof fileActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + '\n...(truncated)';
}

/** Normalize a path for safe comparison (strip trailing slashes) */
function normalizePath(p: string): string {
  let normalized = p.replace(/\/+$/, '') || '/';
  normalized = normalized.replace(/\/+/g, '/');
  return normalized;
}

/** Check if cleanup target is safe (not the project workspace itself) */
function isSafeCleanupTarget(runPath: string, workspacePath: string): boolean {
  return normalizePath(runPath) !== normalizePath(workspacePath);
}

/**
 * Lint Workflow
 * Resolves workspace (PR or issue), runs lint, cleans up, posts result comment
 */
export async function lintWorkflow(input: LintWorkflowInput): Promise<LintWorkflowOutput> {
  log.info('🔍 [Workflow] Lint workflow started', {
    repo: input.repo,
    issueNum: input.issueNum,
    isPR: input.isPR,
  });

  let runPath: string | null = null;
  let needsCleanup = false;

  try {
    // Step 1: Resolve workspace (PR checkout or issue snapshot)
    if (input.isPR) {
      log.info('📸 [Workflow] Step 1: Creating PR checkout worktree');
      runPath = await createPRCheckoutWorktreeActivity(
        input.repo,
        input.issueNum,
        input.workspacePath
      );
      needsCleanup = true;
      log.info('✅ [Workflow] PR checkout created', { runPath });
    } else {
      log.info('📸 [Workflow] Step 1: Resolving snapshot workspace for issue');
      const resolved = await resolveSnapshotWorkspaceForIssueActivity(input.repo, input.issueNum, input.workspacePath);
      runPath = resolved.workspacePath;
      needsCleanup = resolved.cleanupWorkspace;
      log.info('✅ [Workflow] Workspace resolved', { runPath, needsCleanup });
    }

    if (!runPath) {
      throw new Error('No workspace path resolved');
    }

    // Step 2: Run lint
    log.info('🔍 [Workflow] Step 2: Running lint');
    const startedAt = Date.now();
    const result = await runLintActivity({
      workspacePath: runPath,
      timeoutMs: LINT_TIMEOUT_MS,
    });
    const durationMs = Date.now() - startedAt;

    // Step 3: Cleanup if we created a snapshot
    if (needsCleanup && runPath && isSafeCleanupTarget(runPath, input.workspacePath)) {
      log.info('🧹 [Workflow] Step 3: Cleaning up snapshot');
      try {
        await cleanupWorkspaceSnapshotActivity(runPath, input.workspacePath);
        log.info('✅ [Workflow] Snapshot cleaned up');
      } catch (cleanupError) {
        log.warn('⚠️ [Workflow] Cleanup failed (non-fatal)', { error: cleanupError });
      }
    }

    // Step 4: Build and post comment
    const output = [result.stdout, result.stderr].filter(Boolean).join('\n\n');
    const workspaceLabel = runPath.split('/').pop() || runPath;
    const lines = [
      result.ok ? '✅ **Lint passed**' : '❌ **Lint failed**',
      '',
      'Command: `/lint`',
      `Workspace: \`${workspaceLabel}\``,
      `Duration: ${Math.round(durationMs / 1000)}s`,
      '',
      '### Output',
      '```',
      truncate(output, OUTPUT_TRUNCATE),
      '```',
      '',
      '<!-- numrh-saas:command-run -->',
    ];
    const body = truncate(lines.join('\n'), BODY_TRUNCATE);

    log.info('💬 [Workflow] Step 4: Posting lint result comment');
    await createIssueCommentActivity(input.repo, input.issueNum, body);
    log.info('✅ [Workflow] Lint workflow completed');

    return {
      success: true,
      lintOk: result.ok,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error('❌ [Workflow] Lint workflow failed', { error: errorMessage });

    if (needsCleanup && runPath && isSafeCleanupTarget(runPath, input.workspacePath)) {
      try {
        await cleanupWorkspaceSnapshotActivity(runPath, input.workspacePath);
        log.info('🧹 [Workflow] Cleaned up snapshot on error');
      } catch (cleanupError) {
        log.warn('⚠️ [Workflow] Cleanup on error failed', { error: cleanupError });
      }
    }

    // Post error comment
    try {
      const errorBody = [
        '❌ **Lint workflow failed**',
        '',
        `\`\`\`\n${truncate(errorMessage, 4000)}\n\`\`\``,
        '',
        '<!-- numrh-saas:command-run -->',
      ].join('\n');
      await createIssueCommentActivity(input.repo, input.issueNum, errorBody);
    } catch (postError) {
      log.warn('⚠️ [Workflow] Could not post error comment', { error: postError });
    }

    return {
      success: false,
      error: errorMessage,
    };
  }
}
