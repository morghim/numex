/**
 * Workspace-Specific Webhook Routes
 * Handles GitHub webhook events for specific workspaces
 * Route pattern: /api/:workspace_name/github/event
 * 
 * Related to issue #33
 */

import { Router, Request, Response, NextFunction } from 'express';
import { config } from '../../config/index.js';
import { verifyGitHubWebhook } from '../../utils/webhook-verification.js';
import { webhookRateLimit } from '../../middleware/security.middleware.js';
import { projectService } from '../../services/project.service.js';
import {
  startAgentWorkflowForIssue,
  handlePullRequest,
  handlePRReview,
  handleMentionCommandFromIssueComment,
  handleIssueComment,
} from '../../webhook/index.js';
import type { GitHubIssue, GitHubComment, GitHubPullRequest, GitHubWebhookPayload } from '../../webhook/index.js';
import { parseMentionCommand, isBotUser } from '../../webhook/utils/webhook.helpers.js';
import { logger } from '../../utils/logger.js';
import * as path from 'path';
import { GitHubEventAutomationRegistry } from '../../webhook/automation/registry.js';
import { registerAutomationHandlers } from '../../webhook/automation/route-handlers.js';
import { getWorkspaceWebhookSecret } from '../../webhook/automation/workspace-config.js';
import {
  maybeStartAutoPRReview,
  maybeStartAutoFixOnReviewChanges,
  maybeStartSecurityScan,
  maybeStartDependencyAudit,
  maybeStartAutoMergeOnApproval,
} from '../../webhook/automation/pr-automation.js';
import { maybeStartAutoPlanning, isAutoPlanLabel } from '../../webhook/automation/issue-automation.js';
import { getWorkspaceAutomationConfig } from '../../webhook/automation/workspace-config.js';

const router = Router({ mergeParams: true });

/** Event-to-handler registry for workspace webhooks (Issue #88). */
const workspaceWebhookRegistry = new GitHubEventAutomationRegistry();
workspaceWebhookRegistry.register('pull_request', handlePullRequestEvent);
workspaceWebhookRegistry.register('pull_request_review', handlePRReviewEvent);
workspaceWebhookRegistry.register('pull_request_review_comment', handlePRReviewEvent);
workspaceWebhookRegistry.register('issues', handleIssueEvent);
workspaceWebhookRegistry.register('issue_comment', handleIssueCommentEvent);
registerAutomationHandlers(workspaceWebhookRegistry);

/**
 * Workspace context interface
 */
interface WorkspaceContext {
  workspaceName: string;
  workspacePath: string;
  projectId?: string;
  projectName?: string;
  githubRepo?: string;
}

/**
 * Extended request with workspace context (intersection so Express Request path/params/headers/body are preserved)
 */
type WorkspaceWebhookRequest = Request & {
  rawBody?: Buffer;
  workspaceContext?: WorkspaceContext;
};

/**
 * Validate and resolve workspace from URL parameter
 */
async function validateWorkspace(
  req: WorkspaceWebhookRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  logger.http('🔐 [VALIDATE] validateWorkspace middleware called', {
    path: req.path,
    params: req.params,
  });
  const { workspace_name } = req.params;

  if (!workspace_name) {
    logger.warn('⚠️ [VALIDATE] Missing workspace_name in params');
    res.status(400).json({
      error: 'Missing workspace name',
      message: 'Workspace name is required in the URL path',
    });
    return;
  }

  // Ensure workspace_name is a string (handle case where it might be an array)
  const workspaceNameStr = Array.isArray(workspace_name) ? workspace_name[0] : workspace_name;

  // Sanitize workspace name to prevent path traversal
  const sanitizedName = workspaceNameStr.replace(/[^a-zA-Z0-9_-]/g, '');
  if (sanitizedName !== workspaceNameStr) {
    logger.warn('⚠️ Workspace name sanitized', {
      original: workspaceNameStr,
      sanitized: sanitizedName,
    });
  }

  // Resolve workspace path
  const workspacesDir = config.workspacesDir || '/workspaces';
  const workspacePath = path.join(workspacesDir, sanitizedName);

  try {
    // Try to get project from the workspace
    const projectData = await projectService.getProjectByWorkspace(workspacePath);

    if (!projectData) {
      logger.warn('❌ [VALIDATE] Workspace not found or no project', {
        workspacePath,
        sanitizedName,
      });
      res.status(404).json({
        error: 'Workspace not found',
        message: `No project found for workspace: ${sanitizedName}`,
        workspace: sanitizedName,
      });
      return;
    }

    // Attach workspace context to request
    // Use the resolved workspace path from API route, not the database value
    // This ensures the correct workspace path is used (e.g., /workspaces/numrh-development-platform)
    // instead of potentially incorrect database value (e.g., /workspaces/workspace)
    req.workspaceContext = {
      workspaceName: sanitizedName,
      workspacePath: path.resolve(workspacePath),
      projectId: projectData.project.id,
      projectName: projectData.project.name,
      githubRepo: projectData.project.githubRepo,
    };

    logger.info('✅ Workspace validated', {
      workspace: sanitizedName,
      project: projectData.project.name,
      workspacePath: path.resolve(workspacePath),
      projectWorkspacePath: projectData.project.workspacePath,
      usingResolvedPath: true,
    });
    next();
  } catch (error: unknown) {
    logger.error('❌ Error validating workspace', {
      workspace: sanitizedName,
      error: (error as Error).message,
      stack: (error as Error).stack,
    });
    res.status(500).json({
      error: 'Workspace validation failed',
      message: 'Error while validating workspace',
    });
  }
}

/**
 * Webhook signature verification middleware
 * Must be applied after raw body parsing
 */
async function verifyWebhookSignature(
  req: WorkspaceWebhookRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const signature = req.headers['x-hub-signature-256'] || req.headers['X-Hub-Signature-256'];
  let rawBody = req.body; // This should be a Buffer from express.raw()

  // Handle case where Buffer was serialized to JSON (shouldn't happen, but be defensive)
  const rawObj = rawBody as unknown;
  if (rawObj && typeof rawObj === 'object' && !Buffer.isBuffer(rawObj) && (rawObj as { type?: string }).type === 'Buffer' && Array.isArray((rawObj as { data?: number[] }).data)) {
    logger.warn('⚠️ Buffer was serialized, reconstructing from JSON');
    rawBody = Buffer.from((rawObj as { data: number[] }).data);
  }

  if (!rawBody || !Buffer.isBuffer(rawBody)) {
    logger.error('❌ Webhook body is not a Buffer - middleware configuration error', {
      bodyType: rawBody ? typeof rawBody : 'none',
      isBuffer: Buffer.isBuffer(rawBody),
      bodyValue: rawBody ? (typeof rawBody === 'object' ? JSON.stringify(rawBody).substring(0, 100) : String(rawBody).substring(0, 100)) : 'none',
      constructor: rawBody ? rawBody.constructor?.name : 'none',
    });
    res.status(500).json({
      error: 'Server configuration error',
      message: 'Webhook body parsing failed',
    });
    return;
  }

  const webhookSecret =
    await getWorkspaceWebhookSecret(req.workspaceContext?.workspacePath) ??
    config.githubWebhookSecret;

  const isValid = verifyGitHubWebhook(rawBody, signature, webhookSecret);

  if (!isValid) {
    logger.error('❌ Webhook signature verification failed - rejecting request');
    res.status(401).json({
      error: 'Invalid webhook signature',
      message: 'Request signature does not match expected signature',
    });
    return;
  }

  // Store raw body for potential re-use
  req.rawBody = rawBody;

  // Parse JSON body after verification
  try {
    req.body = JSON.parse(rawBody.toString('utf8'));
  } catch (parseError: unknown) {
    logger.error('❌ Failed to parse webhook body as JSON', {
      error: (parseError as Error).message,
      stack: (parseError as Error).stack,
    });
    res.status(400).json({
      error: 'Invalid JSON payload',
      message: 'Request body is not valid JSON',
    });
    return;
  }

  next();
}

/**
 * Handle GitHub ping event
 */
async function handlePingEvent(
  req: WorkspaceWebhookRequest,
  res: Response
): Promise<void> {
  const deliveryId = req.headers['x-github-delivery'] || req.headers['X-GitHub-Delivery'];
  const hookId = req.headers['x-github-hook-id'] || req.headers['X-GitHub-Hook-ID'];
  const { workspaceContext } = req;

  logger.info('✅ GitHub connection verified', {
    workspace: workspaceContext?.workspaceName,
    deliveryId: Array.isArray(deliveryId) ? deliveryId[0] : deliveryId || '(none)',
    hookId: Array.isArray(hookId) ? hookId[0] : hookId || '(none)',
  });

  res.status(200).json({
    status: 'ok',
    message: 'pong',
    workspace: workspaceContext?.workspaceName,
    project: workspaceContext?.projectName,
    deliveryId: Array.isArray(deliveryId) ? deliveryId[0] : deliveryId,
    hookId: Array.isArray(hookId) ? hookId[0] : hookId,
  });
}

/**
 * Handle pull request events
 */
async function handlePullRequestEvent(
  req: WorkspaceWebhookRequest,
  res: Response
): Promise<void> {
  const { action, pull_request, repository } = req.body as GitHubWebhookPayload;
  const { workspaceContext } = req;
  const repo = repository?.full_name;

  if (!repo || !pull_request) {
    logger.warn('⚠️ Pull request event missing required data', {
      workspace: workspaceContext?.workspaceName,
    });
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  logger.info('📥 Received pull_request event', {
    workspace: workspaceContext?.workspaceName,
    action,
    repo,
  });

  // Respond immediately (202 Accepted)
  res.status(202).json({
    status: 'accepted',
    message: 'Processing PR event...',
    workspace: workspaceContext?.workspaceName,
  });

  // Process asynchronously with workspace context
  const prNumber = (pull_request as GitHubPullRequest).number;
  handlePullRequest(repo, pull_request as GitHubPullRequest, action || 'unknown', workspaceContext?.workspacePath).catch((err: Error) => {
    logger.error('❌ Unhandled error in handlePullRequest', {
      workspace: workspaceContext?.workspaceName,
      error: err.message,
      stack: err.stack,
    });
  });
  maybeStartAutoPRReview(repo, prNumber, action || 'unknown', workspaceContext?.workspacePath).catch((err: Error) => {
    logger.error('❌ Unhandled error in maybeStartAutoPRReview', {
      workspace: workspaceContext?.workspaceName,
      error: err.message,
    });
  });
  maybeStartSecurityScan(repo, prNumber, action || 'unknown', workspaceContext?.workspacePath).catch((err: Error) => {
    logger.error('❌ Unhandled error in maybeStartSecurityScan', { workspace: workspaceContext?.workspaceName, error: err.message });
  });
  maybeStartDependencyAudit(repo, prNumber, action || 'unknown', workspaceContext?.workspacePath).catch((err: Error) => {
    logger.error('❌ Unhandled error in maybeStartDependencyAudit', { workspace: workspaceContext?.workspaceName, error: err.message });
  });
}

/**
 * Handle PR review events
 */
async function handlePRReviewEvent(
  req: WorkspaceWebhookRequest,
  res: Response
): Promise<void> {
  const { action, pull_request, repository, comment, review } = req.body as GitHubWebhookPayload;
  const { workspaceContext } = req;
  const repo = repository?.full_name;

  if (!repo || !pull_request) {
    logger.warn('⚠️ PR review event missing required data', {
      workspace: workspaceContext?.workspaceName,
    });
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  logger.info('📥 Received PR review event', {
    workspace: workspaceContext?.workspaceName,
    action,
    repo,
  });

  // Respond immediately
  res.status(202).json({
    status: 'accepted',
    message: 'Processing PR review...',
    workspace: workspaceContext?.workspaceName,
  });

  // Process asynchronously
  const reviewComment = comment || review || req.body;

  // Log workspace context before calling handler
  logger.info('📤 [API] Calling handleMentionCommandFromIssueComment (PR Review)', {
    workspace: workspaceContext?.workspaceName,
    workspacePath: workspaceContext?.workspacePath,
    repo,
    prNumber: (pull_request as GitHubPullRequest).number,
    hasWorkspaceContext: !!workspaceContext,
    hasWorkspacePath: !!workspaceContext?.workspacePath,
  });

  const prNumber = (pull_request as GitHubPullRequest).number;
  const reviewPayload = (req.body as { review?: { state?: string; user?: { login?: string; type?: string } } })?.review;
  Promise.all([
    Promise.resolve(handleMentionCommandFromIssueComment({
      repo,
      issue: { number: prNumber, pull_request: {} } as GitHubIssue,
      comment: reviewComment as GitHubComment,
      workspacePath: workspaceContext?.workspacePath, // Pass workspace-specific path
    })).catch((err: Error) => {
      logger.error('❌ Error in mention-command handler', {
        workspace: workspaceContext?.workspaceName,
        error: err.message,
        stack: err.stack,
      });
    }),
    Promise.resolve(handlePRReview(repo, pull_request as GitHubPullRequest, req.body as Record<string, unknown>, workspaceContext?.workspacePath)).catch((err: Error) => {
      logger.error('❌ Error in handlePRReview', {
        workspace: workspaceContext?.workspaceName,
        error: err.message,
        stack: err.stack,
      });
    }),
    (req.body as { action?: string }).action === 'submitted' && reviewPayload
      ? Promise.all([
          maybeStartAutoFixOnReviewChanges(repo, prNumber, reviewPayload, workspaceContext?.workspacePath, isBotUser).catch((err: Error) => {
            logger.error('❌ Error in maybeStartAutoFixOnReviewChanges', { workspace: workspaceContext?.workspaceName, error: err.message });
          }),
          maybeStartAutoMergeOnApproval(repo, prNumber, reviewPayload, workspaceContext?.workspacePath).catch((err: Error) => {
            logger.error('❌ Error in maybeStartAutoMergeOnApproval', { workspace: workspaceContext?.workspaceName, error: err.message });
          }),
        ])
      : Promise.resolve(),
  ]).catch(() => {
    // Ignore errors - already logged above
  });
}

/**
 * Handle issue events
 */
async function handleIssueEvent(
  req: WorkspaceWebhookRequest,
  res: Response
): Promise<void> {
  const { action, issue, repository, label } = req.body as GitHubWebhookPayload;
  const { workspaceContext } = req;
  const repo = repository?.full_name;
  const issueNum = issue?.number;

  if (!repository || !issue || !issueNum) {
    logger.info('⚠️ Event ignored: missing data', {
      workspace: workspaceContext?.workspaceName,
    });
    res.status(200).json({
      status: 'ignored',
      message: 'Event ignored (missing repository/issue data)',
      workspace: workspaceContext?.workspaceName,
    });
    return;
  }

  logger.info('✅ Processing event', {
    workspace: workspaceContext?.workspaceName,
    repo,
    issueNum,
    action,
  });

  // Handle issue opened
  if (action === 'opened') {
    const automationConfig = workspaceContext?.workspacePath
      ? await getWorkspaceAutomationConfig(workspaceContext.workspacePath)
      : null;
    const willAutoPlan = automationConfig?.autoPlanOnIssueOpen === true && !!workspaceContext?.workspacePath;

    if (willAutoPlan) {
      res.status(202).json({
        status: 'accepted',
        message: 'Issue opened; auto-planning started.',
        workspace: workspaceContext?.workspaceName,
      });
      maybeStartAutoPlanning(repo!, issueNum, issue as { title?: string; body?: string; number?: number }, workspaceContext?.workspacePath).catch((err: Error) => {
        logger.error('❌ Unhandled error in maybeStartAutoPlanning', {
          workspace: workspaceContext?.workspaceName,
          error: err.message,
        });
      });
    } else {
      res.status(200).json({
        status: 'ok',
        message: 'Issue opened; waiting for readiness label.',
        workspace: workspaceContext?.workspaceName,
      });
    }
    return;
  }

  // Handle issue labeled
  if (action === 'labeled') {
    const labelName = label?.name?.toLowerCase() || '';
    logger.info('🏷️ Issue labeled', {
      workspace: workspaceContext?.workspaceName,
      repo,
      issueNum,
      labelName,
    });

    const triggerLabels = ['ready', 'agent:ready', 'ready:agent'];
    const isTrigger = triggerLabels.some((lbl) => labelName === lbl);

    if (isTrigger) {
      res.status(202).json({
        status: 'accepted',
        message: 'Starting agent workflow from label...',
        workspace: workspaceContext?.workspaceName,
      });
      startAgentWorkflowForIssue(repo!, issueNum, issue, undefined, undefined, workspaceContext?.workspacePath)
        .then(async (workflowId) => {
          try {
            const { githubService } = await import('../../services/github.js');
            await githubService.postComment(
              repo!,
              issueNum,
              `🤖 **Agent Workflow Started**\n\nWorkflow ID: \`${workflowId}\`\nWorkspace: \`${workspaceContext?.workspaceName}\`\nLabel: \`${labelName}\``
            );
          } catch (commentError: unknown) {
            logger.warn('⚠️ Could not post start comment', {
              workspace: workspaceContext?.workspaceName,
              error: (commentError as Error).message,
            });
          }
        })
        .catch(async (err: Error) => {
          logger.error('❌ Error starting workflow', {
            workspace: workspaceContext?.workspaceName,
            repo,
            issueNum,
            error: err.message,
            stack: err.stack,
          });
          try {
            const { githubService } = await import('../../services/github.js');
            await githubService.postErrorComment(repo!, issueNum, err);
          } catch (commentError: unknown) {
            logger.error('❌ Failed to post error comment', {
              workspace: workspaceContext?.workspaceName,
              error: (commentError as Error).message,
              stack: (commentError as Error).stack,
            });
          }
        });
      return;
    }

    const automationConfig = workspaceContext?.workspacePath
      ? await getWorkspaceAutomationConfig(workspaceContext.workspacePath)
      : null;
    if (automationConfig && isAutoPlanLabel(labelName, automationConfig)) {
      res.status(202).json({
        status: 'accepted',
        message: 'Starting auto-planning from label...',
        workspace: workspaceContext?.workspaceName,
      });
      maybeStartAutoPlanning(repo!, issueNum, issue as { title?: string; body?: string; number?: number }, workspaceContext?.workspacePath).catch((err: Error) => {
        logger.error('❌ Unhandled error in maybeStartAutoPlanning (labeled)', {
          workspace: workspaceContext?.workspaceName,
          error: err.message,
        });
      });
      return;
    }

    res.status(200).json({
      status: 'ignored',
      message: 'Label not a trigger.',
      workspace: workspaceContext?.workspaceName,
    });
    return;
  }

  // Unknown issue action
  res.status(200).json({
    status: 'ignored',
    message: `Issue action '${action}' not handled`,
    workspace: workspaceContext?.workspaceName,
  });
}

/**
 * Handle issue comment events
 */
async function handleIssueCommentEvent(
  req: WorkspaceWebhookRequest,
  res: Response
): Promise<void> {
  const { action, issue, comment, repository } = req.body as GitHubWebhookPayload;
  const { workspaceContext } = req;
  const repo = repository?.full_name;
  const issueNum = issue?.number;

  if (!repo || !issueNum || !comment) {
    logger.warn('⚠️ Issue comment event missing required data', {
      workspace: workspaceContext?.workspaceName,
    });
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository, issue, or comment data is missing',
    });
    return;
  }

  logger.info('📨 Received issue_comment event', {
    workspace: workspaceContext?.workspaceName,
    action,
    repo,
    issueNum,
  });

  // Respond immediately
  res.status(202).json({
    status: 'accepted',
    message: 'Updating agent...',
    workspace: workspaceContext?.workspaceName,
  });

  // Process asynchronously
  // Supported commands include /plan, /proceed-to-plan (Issue #90), /review, /fix, etc. (see webhook.helpers.parseMentionCommand).
  const mentionCmd = parseMentionCommand((comment as GitHubComment)?.body);

  if (!mentionCmd) {
    // Discussion phase (Issue #90): when enabled, route non-command comments to Q&A agent.
    if (config.enableDiscussionQa) {
      logger.info('💬 Discussion Q&A: processing non-command comment', {
        workspace: workspaceContext?.workspaceName,
        repo,
        issueNum,
      });
      Promise.resolve(handleIssueComment(repo, issueNum, comment as GitHubComment)).catch((err: Error) => {
        logger.error('❌ Error in issue-comment (Q&A) handler', {
          workspace: workspaceContext?.workspaceName,
          error: err.message,
          stack: err.stack,
        });
      });
    } else {
      logger.info('ℹ️ Ignoring non-command issue comment', {
        workspace: workspaceContext?.workspaceName,
        repo,
        issueNum,
      });
    }
    return;
  }

  logger.info('📤 [API] Calling handleMentionCommandFromIssueComment (command detected)', {
    workspace: workspaceContext?.workspaceName,
    workspacePath: workspaceContext?.workspacePath,
    repo,
    issueNum,
    command: mentionCmd.command,
  });

  Promise.resolve(handleMentionCommandFromIssueComment({ 
    repo, 
    issue: issue as GitHubIssue, 
    comment: comment as GitHubComment,
    workspacePath: workspaceContext?.workspacePath, // Pass workspace-specific path
  })).catch((err: Error) => {
    logger.error('❌ Error in mention-command handler', {
      workspace: workspaceContext?.workspaceName,
      error: err.message,
      stack: err.stack,
    });
  });
}

/**
 * Main workspace webhook handler
 * Route: POST /api/:workspace_name/github/event
 */
router.post(
  '/event',
  (req: Request, res: Response, next: NextFunction) => {
    logger.http('🎯 [ROUTER] POST /event handler called', {
      path: req.path,
      params: req.params,
    });
    next();
  },
  webhookRateLimit,
  validateWorkspace,
  verifyWebhookSignature,
  async (req: WorkspaceWebhookRequest, res: Response, _next: NextFunction) => {
    try {
      const eventHeader = req.headers['x-github-event'] || req.headers['X-GitHub-Event'];
      const event = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;
      const { workspaceContext } = req;

      if (!event) {
        logger.warn('⚠️ Missing X-GitHub-Event header', {
          workspace: workspaceContext?.workspaceName,
        });
        res.status(400).json({
          error: 'Missing event type',
          message: 'X-GitHub-Event header is required',
        });
        return;
      }

      logger.info('📥 Received webhook event', {
        workspace: workspaceContext?.workspaceName,
        event,
      });

      // Handle ping event (no registry)
      if (event === 'ping' || event.toLowerCase() === 'ping') {
        await handlePingEvent(req, res);
        return;
      }

      // Dispatch by event type via registry (Issue #88)
      const handled = await workspaceWebhookRegistry.handle(event, req, res);
      if (handled) {
        return;
      }

      logger.info('⚠️ Unknown event type', {
        workspace: workspaceContext?.workspaceName,
        event,
      });
      res.status(200).json({
        status: 'ignored',
        message: `Event type '${event}' not handled`,
        workspace: workspaceContext?.workspaceName,
      });
    } catch (error: unknown) {
      logger.error('❌ Error handling webhook', {
        workspace: req.workspaceContext?.workspaceName,
        error: (error as Error).message,
        stack: (error as Error).stack,
      });

      if (!res.headersSent) {
        res.status(500).json({
          error: 'Internal server error',
          message: 'An error occurred processing the webhook',
        });
      }
    }
  }
);

export default router;
