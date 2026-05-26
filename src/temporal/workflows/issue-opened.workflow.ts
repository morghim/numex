/**
 * Issue Opened Workflow
 * Handles GitHub issue opened events
 * Orchestrates workspace creation, agent spawning, and session management
 * 
 * Note: This workflow is a simplified version that orchestrates activities.
 * The actual agent spawning with callbacks is handled in the webhook server
 * for now, as workflows cannot use callbacks directly.
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as fileActivities from '../activities/file.activities.js';
import type * as githubActivities from '../activities/github.activities.js';
import type * as sessionActivities from '../activities/session.activities.js';

export interface IssueOpenedWorkflowInput {
  repo: string;
  issueNum: number;
  issue: {
    title: string;
    body?: string;
  };
  workspacePath: string;
}

export interface IssueOpenedWorkflowOutput {
  success: boolean;
  snapshotPath: string | null;
  sessionId: string | null;
  error?: string;
}

const {
  resolveSnapshotWorkspaceForIssueActivity,
  verifyWorkspaceActivity,
  cleanupWorkspaceSnapshotActivity,
} = proxyActivities<typeof fileActivities>({
  startToCloseTimeout: '5 minutes',
  retry: {
    maximumAttempts: 2,
    initialInterval: '5s',
  },
});

const {
  getIssueDetailsForPromptActivity,
  createIssueCommentActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 3,
    initialInterval: '2s',
  },
});

const {
  getOrCreateSessionIdActivity,
  connectSessionToIssueActivity,
} = proxyActivities<typeof sessionActivities>({
  startToCloseTimeout: '1 minute',
  retry: { maximumAttempts: 2 },
});

/**
 * Handle issue opened workflow
 * Creates workspace and prepares for agent spawning
 * 
 * Note: Agent spawning with callbacks is complex and handled in webhook server.
 * This workflow focuses on workspace preparation and orchestration.
 */
export async function issueOpenedWorkflow(
  input: IssueOpenedWorkflowInput
): Promise<IssueOpenedWorkflowOutput> {
  log.info('🆕 [Workflow] Issue opened workflow started', {
    repo: input.repo,
    issueNum: input.issueNum,
    title: input.issue.title,
  });

  let tempSnapshotPath: string | null = null;

  try {
    // Step 1: Verify workspace exists
    log.info('📋 [Workflow] Step 1: Verifying workspace path');
    const workspaceCheck = await verifyWorkspaceActivity(input.workspacePath);
    
    if (!workspaceCheck.exists) {
      log.warn('⚠️ [Workflow] Workspace path may not exist', { 
        workspacePath: input.workspacePath,
        error: workspaceCheck.error 
      });
    } else {
      log.info('✅ [Workflow] Workspace verified', { 
        fileCount: workspaceCheck.fileCount 
      });
    }

    // Step 2: Resolve or create snapshot workspace
    log.info('📸 [Workflow] Step 2: Resolving snapshot workspace');
    const snapshotResult = await resolveSnapshotWorkspaceForIssueActivity(
      input.repo,
      input.issueNum,
      input.workspacePath
    );
    tempSnapshotPath = snapshotResult.workspacePath;
    
    log.info('✅ [Workflow] Snapshot workspace resolved', { 
      snapshotPath: tempSnapshotPath,
      sessionId: snapshotResult.sessionId,
      cleanupWorkspace: snapshotResult.cleanupWorkspace,
    });

    // Use session activity when issue context exists (session ready before agent chat in planning/agent-coordination)
    // Session is scoped to the snapshot workspace to prevent cross-workspace session reuse.
    let sessionId: string | null = snapshotResult.sessionId;
    if (input.repo && input.issueNum) {
      try {
        if (!sessionId) {
          const sessionInfo = await getOrCreateSessionIdActivity(input.repo, input.issueNum, tempSnapshotPath);
          sessionId = sessionInfo.sessionId || null;
          log.info('✅ [Workflow] Session get-or-create for issue (workspace-scoped)', {
            sessionId,
            isNew: sessionInfo.isNew,
            snapshotPath: tempSnapshotPath,
          });
        }
        if (sessionId) {
          await connectSessionToIssueActivity(input.repo, input.issueNum, sessionId, tempSnapshotPath, tempSnapshotPath);
          log.info('✅ [Workflow] Session connected to issue (workspace-scoped, ready before agent chat)', {
            sessionId,
            snapshotPath: tempSnapshotPath,
          });
        }
      } catch (sessionError: unknown) {
        const msg = sessionError instanceof Error ? sessionError.message : String(sessionError);
        log.warn('⚠️ [Workflow] Session activity failed, continuing', { error: msg });
      }
    }

    // Step 3: Get issue details (for logging/context)
    log.info('📋 [Workflow] Step 3: Getting issue details');
    const issueDetails = await getIssueDetailsForPromptActivity(
      input.repo,
      input.issueNum
    );
    
    log.info('✅ [Workflow] Issue details retrieved', {
      title: issueDetails.title,
      hasBody: !!issueDetails.body,
    });

    // Step 4: Post initial comment
    log.info('💬 [Workflow] Step 4: Posting initial comment');
    const initialComment = `🤖 **Processing Issue**\n\nIssue: ${issueDetails.title}\n\n✅ Workspace prepared. Agent will start processing shortly.\n\n<!-- numrh-saas:command-run -->`;
    
    await createIssueCommentActivity(input.repo, input.issueNum, initialComment);
    log.info('✅ [Workflow] Initial comment posted');

    log.info('✅ [Workflow] Issue opened workflow completed successfully', {
      snapshotPath: tempSnapshotPath,
      sessionId,
    });

    return {
      success: true,
      snapshotPath: tempSnapshotPath,
      sessionId,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error('❌ [Workflow] Issue opened workflow failed', { error: errorMessage });

    // Cleanup on error
    if (tempSnapshotPath) {
      try {
        await cleanupWorkspaceSnapshotActivity(tempSnapshotPath, input.workspacePath);
        log.info('🧹 [Workflow] Cleaned up snapshot on error');
      } catch (cleanupError) {
        log.warn('⚠️ [Workflow] Cleanup failed', { error: cleanupError });
      }
    }

    // Post error comment to GitHub
    try {
      await createIssueCommentActivity(
        input.repo,
        input.issueNum,
        `❌ **Error processing issue:**\n\n${errorMessage}\n\nPlease check the server logs for more details.\n\n<!-- numrh-saas:command-run -->`
      );
      log.info('💬 [Workflow] Error comment posted');
    } catch (commentError) {
      log.error('❌ [Workflow] Failed to post error comment', { error: commentError });
    }

    return {
      success: false,
      snapshotPath: tempSnapshotPath,
      sessionId: null,
      error: errorMessage,
    };
  }
}
