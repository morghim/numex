/**
 * PR Checkout and Build Workflow
 * Orchestrates PR checkout and build/test checks
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as buildActivities from '../activities/build.activities.js';
import type * as fileActivities from '../activities/file.activities.js';

export interface PRCheckoutBuildWorkflowInput {
  repo: string;
  prNumber: number;
  mode: 'check' | 'tests-default' | 'tests-full';
  timeoutMs: number;
}

export interface PRCheckoutBuildWorkflowOutput {
  success: boolean;
  workspacePath: string | null;
  buildResult: {
    ok: boolean;
    steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }>;
  } | null;
  error?: string;
}

const {
  createPRCheckoutWorktreeActivity,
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
  cleanupWorkspaceSnapshotActivity,
} = proxyActivities<typeof fileActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

/**
 * PR Checkout and Build Workflow
 * Checks out PR branch and runs build/test checks
 */
export async function prCheckoutBuildWorkflow(
  input: PRCheckoutBuildWorkflowInput
): Promise<PRCheckoutBuildWorkflowOutput> {
  log.info('🔨 [Workflow] PR checkout and build workflow started', {
    repo: input.repo,
    prNumber: input.prNumber,
    mode: input.mode,
  });

  let workspacePath: string | null = null;

  try {
    // Step 1: Create PR checkout worktree
    log.info('📸 [Workflow] Step 1: Creating PR checkout worktree');
    workspacePath = await createPRCheckoutWorktreeActivity(input.repo, input.prNumber);
    log.info('✅ [Workflow] PR checkout worktree created', { workspacePath });

    // Step 2: Run build checks
    log.info('🔨 [Workflow] Step 2: Running build checks', { mode: input.mode });
    const buildResult = await runBuildChecksActivity({
      workspacePath,
      mode: input.mode,
      timeoutMs: input.timeoutMs,
    });
    
    log.info('✅ [Workflow] Build checks completed', {
      ok: buildResult.ok,
      steps: buildResult.steps.length,
    });

    // Step 3: Cleanup worktree
    log.info('🧹 [Workflow] Step 3: Cleaning up worktree');
    try {
      await cleanupWorkspaceSnapshotActivity(workspacePath);
      log.info('✅ [Workflow] Worktree cleaned up');
    } catch (cleanupError) {
      log.warn('⚠️ [Workflow] Cleanup failed', { error: cleanupError });
      // Don't fail the workflow if cleanup fails
    }

    log.info('✅ [Workflow] PR checkout and build workflow completed successfully');

    return {
      success: true,
      workspacePath: null, // Cleaned up
      buildResult,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error('❌ [Workflow] PR checkout and build workflow failed', { error: errorMessage });

    // Cleanup on error
    if (workspacePath) {
      try {
        await cleanupWorkspaceSnapshotActivity(workspacePath);
        log.info('🧹 [Workflow] Cleaned up worktree on error');
      } catch (cleanupError) {
        log.warn('⚠️ [Workflow] Cleanup failed on error', { error: cleanupError });
      }
    }

    return {
      success: false,
      workspacePath: null,
      buildResult: null,
      error: errorMessage,
    };
  }
}
