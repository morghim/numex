/**
 * PR Review Workflow
 * Orchestrates PR review process including checkout, review, and posting results
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as fileActivities from '../activities/file.activities.js';

export interface PRReviewWorkflowInput {
  repo: string;
  prNumber: number;
  workspacePath: string;
}

export interface PRReviewWorkflowOutput {
  success: boolean;
  snapshotPath: string | null;
  reviewSubmitted: boolean;
  reviewUrl: string | null;
  error?: string;
}

const {
  createPRCheckoutWorktreeActivity,
  getPRDetailsActivity,
  createIssueCommentActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '10 minutes',
  retry: {
    maximumAttempts: 2,
    initialInterval: '5s',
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
 * PR Review Workflow
 * Creates PR checkout, runs review, and posts results
 */
export async function prReviewWorkflow(
  input: PRReviewWorkflowInput
): Promise<PRReviewWorkflowOutput> {
  log.info('🔍 [Workflow] PR review workflow started', {
    repo: input.repo,
    prNumber: input.prNumber,
  });

  let snapshotPath: string | null = null;

  try {
    // Step 1: Create PR checkout worktree (use input.workspacePath so correct git repo is used)
    log.info('📸 [Workflow] Step 1: Creating PR checkout worktree');
    snapshotPath = await createPRCheckoutWorktreeActivity(input.repo, input.prNumber, input.workspacePath);
    log.info('✅ [Workflow] PR checkout worktree created', { snapshotPath });

    // Step 2: Get PR details
    log.info('📋 [Workflow] Step 2: Getting PR details');
    const prDetails = await getPRDetailsActivity(input.repo, input.prNumber);
    log.info('✅ [Workflow] PR details retrieved', { title: prDetails.title });

    // Step 3: Run PR review (this is done via activity in the webhook server)
    // Note: The actual review logic uses prReviewer service which is complex
    // For now, we'll just prepare the workspace and let the webhook handle the review
    log.info('🔍 [Workflow] Step 3: PR review workspace prepared');
    log.info('ℹ️ [Workflow] Note: Actual review execution handled by webhook server');

    // Step 4: Post initial comment
    log.info('💬 [Workflow] Step 4: Posting initial comment');
    const initialComment = `🔍 **PR Review Started**\n\nReviewing PR #${input.prNumber}: ${prDetails.title}\n\nWorkspace prepared. Review in progress...\n\n<!-- numrh-saas:command-run -->`;
    
    await createIssueCommentActivity(input.repo, input.prNumber, initialComment);
    log.info('✅ [Workflow] Initial comment posted');

    log.info('✅ [Workflow] PR review workflow completed successfully');

    return {
      success: true,
      snapshotPath,
      reviewSubmitted: false, // Actual review happens in webhook
      reviewUrl: null,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error('❌ [Workflow] PR review workflow failed', { error: errorMessage });

    // Cleanup on error
    if (snapshotPath) {
      try {
        await cleanupWorkspaceSnapshotActivity(snapshotPath, input.workspacePath);
        log.info('🧹 [Workflow] Cleaned up snapshot on error');
      } catch (cleanupError) {
        log.warn('⚠️ [Workflow] Cleanup failed on error', { error: cleanupError });
      }
    }

    // Post error comment
    try {
      await createIssueCommentActivity(
        input.repo,
        input.prNumber,
        `❌ **PR Review Failed**\n\n${errorMessage}\n\nPlease check the server logs for more details.\n\n<!-- numrh-saas:command-run -->`
      );
    } catch (commentError) {
      log.error('❌ [Workflow] Failed to post error comment', { error: commentError });
    }

    return {
      success: false,
      snapshotPath: null,
      reviewSubmitted: false,
      reviewUrl: null,
      error: errorMessage,
    };
  }
}
