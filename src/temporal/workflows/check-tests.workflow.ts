/**
 * Check/Tests Workflow
 * Orchestrates /check and /tests commands through Temporal:
 *   1. Resolve workspace (PR checkout or issue snapshot)
 *   2. Run build checks (with correct package manager and script introspection)
 *   3. Cleanup snapshot
 *   4. Post result comment to GitHub
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as buildActivities from '../activities/build.activities.js';
import type * as fileActivities from '../activities/file.activities.js';

export interface CheckTestsWorkflowInput {
  repo: string;
  issueNum: number;
  workspacePath: string;
  isPR: boolean;
  /** 'check' = build only, 'tests-default' = build + test, 'tests-full' = build + test */
  mode: 'check' | 'tests-default' | 'tests-full';
  /** Original command string for display (e.g. '/check', '/tests') */
  command: string;
}

export interface CheckTestsWorkflowOutput {
  success: boolean;
  checksOk?: boolean;
  error?: string;
}

const CHECK_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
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
  runBuildChecksActivity,
} = proxyActivities<typeof buildActivities>({
  startToCloseTimeout: '15 minutes',
  retry: {
    maximumAttempts: 1, // Don't retry build checks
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

function normalizePath(p: string): string {
  let normalized = p.replace(/\/+$/, '') || '/';
  normalized = normalized.replace(/\/+/g, '/');
  return normalized;
}

function isSafeCleanupTarget(runPath: string, workspacePath: string): boolean {
  return normalizePath(runPath) !== normalizePath(workspacePath);
}

/**
 * Check/Tests Workflow
 * Resolves workspace, runs build/test checks, cleans up, posts result comment
 */
export async function checkTestsWorkflow(input: CheckTestsWorkflowInput): Promise<CheckTestsWorkflowOutput> {
  log.info('🔨 [Workflow] Check/tests workflow started', {
    repo: input.repo,
    issueNum: input.issueNum,
    isPR: input.isPR,
    mode: input.mode,
    command: input.command,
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

    // Step 2: Run build checks
    log.info('🔨 [Workflow] Step 2: Running build checks', { mode: input.mode });
    const startedAt = Date.now();
    const result = await runBuildChecksActivity({
      workspacePath: runPath,
      mode: input.mode,
      timeoutMs: CHECK_TIMEOUT_MS,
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
    const workspaceLabel = runPath.split('/').pop() || runPath;
    const wantsFull = input.mode === 'tests-full';
    const lines = [
      result.ok ? '✅ **Checks passed**' : '❌ **Checks failed**',
      '',
      `Command: \`${input.command}\`${input.command === '/tests' ? (wantsFull ? ' (full)' : ' (default)') : ''}`,
      `Workspace: \`${workspaceLabel}\``,
      `Duration: ${Math.round(durationMs / 1000)}s`,
      '',
      '### Output (truncated)',
      ...result.steps.flatMap((s) => [
        `#### ${s.ok ? '✅' : '❌'} ${s.label}`,
        '```',
        truncate([s.stdout, s.stderr].filter(Boolean).join('\n\n'), OUTPUT_TRUNCATE),
        '```',
      ]),
      '',
      '<!-- numrh-saas:command-run -->',
    ];
    const body = truncate(lines.join('\n'), BODY_TRUNCATE);

    log.info('💬 [Workflow] Step 4: Posting check result comment');
    await createIssueCommentActivity(input.repo, input.issueNum, body);
    log.info('✅ [Workflow] Check/tests workflow completed');

    return {
      success: true,
      checksOk: result.ok,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error('❌ [Workflow] Check/tests workflow failed', { error: errorMessage });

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
        `❌ **${input.command} workflow failed**`,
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
