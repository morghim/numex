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
  handleIssueComment,
  handlePullRequest,
  handlePRReview,
  handleMentionCommandFromIssueComment,
} from '../../webhook-server.js';
import { logger } from '../../utils/logger.js';
import { toApiError } from '../../utils/errors.js';
import path from 'path';

const router = Router({ mergeParams: true });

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
 * Extended request with workspace context
 */
interface WorkspaceWebhookRequest extends Request {
  rawBody?: Buffer;
  workspaceContext?: WorkspaceContext;
}

/**
 * GitHub webhook payload interface
 */
interface GitHubWebhookPayload {
  action?: string;
  issue?: {
    number: number;
    title?: string;
    body?: string;
    state?: string;
  };
  comment?: {
    body?: string;
    user?: {
      login?: string;
    };
  };
  repository?: {
    full_name?: string;
    name?: string;
    owner?: {
      login?: string;
    };
  };
  pull_request?: any;
  label?: {
    name?: string;
  };
  review?: {
    body?: string;
    state?: string;
    user?: {
      login?: string;
    };
  };
}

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
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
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
function verifyWebhookSignature(
  req: WorkspaceWebhookRequest,
  res: Response,
  next: NextFunction
): void {
  const signature = req.headers['x-hub-signature-256'] || req.headers['X-Hub-Signature-256'];
  let rawBody = req.body; // This should be a Buffer from express.raw()

  // Handle case where Buffer was serialized to JSON (shouldn't happen, but be defensive)
  if (rawBody && typeof rawBody === 'object' && !Buffer.isBuffer(rawBody) && rawBody.type === 'Buffer' && Array.isArray(rawBody.data)) {
    logger.warn('⚠️ Buffer was serialized, reconstructing from JSON');
    rawBody = Buffer.from(rawBody.data);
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

  // TODO: Support workspace-specific webhook secrets
  // For now, use the global webhook secret
  const webhookSecret = config.githubWebhookSecret;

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
      error: parseError instanceof Error ? parseError.message : String(parseError),
      stack: parseError instanceof Error ? parseError.stack : undefined,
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
  handlePullRequest(repo, pull_request, action || 'unknown').catch((err: Error) => {
    logger.error('❌ Unhandled error in handlePullRequest', {
      workspace: workspaceContext?.workspaceName,
      error: err.message,
      stack: err.stack,
    });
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
    prNumber: pull_request.number,
    hasWorkspaceContext: !!workspaceContext,
    hasWorkspacePath: !!workspaceContext?.workspacePath,
  });

  Promise.all([
    Promise.resolve(handleMentionCommandFromIssueComment({
      repo,
      issue: { number: pull_request.number, pull_request: {} },
      comment: reviewComment,
      workspacePath: workspaceContext?.workspacePath, // Pass workspace-specific path
    })).catch((err: Error) => {
      logger.error('❌ Error in mention-command handler', {
        workspace: workspaceContext?.workspaceName,
        error: err.message,
        stack: err.stack,
      });
    }),
    Promise.resolve(handlePRReview(repo, pull_request, req.body)).catch((err: Error) => {
      logger.error('❌ Error in handlePRReview', {
        workspace: workspaceContext?.workspaceName,
        error: err.message,
        stack: err.stack,
      });
    }),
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
    logger.info('ℹ️ Issue opened', {
      workspace: workspaceContext?.workspaceName,
      repo,
      issueNum,
    });
    res.status(200).json({
      status: 'ok',
      message: 'Issue opened; waiting for readiness label.',
      workspace: workspaceContext?.workspaceName,
    });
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

    if (!isTrigger) {
      logger.info('ℹ️ Label is not a trigger', {
        workspace: workspaceContext?.workspaceName,
        labelName,
      });
      res.status(200).json({
        status: 'ignored',
        message: 'Label not a trigger.',
        workspace: workspaceContext?.workspaceName,
      });
      return;
    }

    // Respond immediately
    res.status(202).json({
      status: 'accepted',
      message: 'Starting agent workflow from label...',
      workspace: workspaceContext?.workspaceName,
    });

    // Process asynchronously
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
            error: commentError instanceof Error ? commentError.message : String(commentError),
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
            error: commentError instanceof Error ? commentError.message : String(commentError),
            stack: commentError instanceof Error ? commentError.stack : undefined,
          });
        }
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
  // Log workspace context before calling handler
  logger.info('📤 [API] Calling handleMentionCommandFromIssueComment', {
    workspace: workspaceContext?.workspaceName,
    workspacePath: workspaceContext?.workspacePath,
    repo,
    issueNum,
    hasWorkspaceContext: !!workspaceContext,
    hasWorkspacePath: !!workspaceContext?.workspacePath,
  });

  Promise.all([
    Promise.resolve(handleMentionCommandFromIssueComment({ 
      repo, 
      issue, 
      comment,
      workspacePath: workspaceContext?.workspacePath, // Pass workspace-specific path
    })).catch((err: Error) => {
      logger.error('❌ Error in mention-command handler', {
        workspace: workspaceContext?.workspaceName,
        error: err.message,
        stack: err.stack,
      });
    }),
    Promise.resolve(handleIssueComment(repo, issueNum, comment)).catch((err: Error) => {
      logger.error('❌ Error in handleIssueComment', {
        workspace: workspaceContext?.workspaceName,
        error: err.message,
        stack: err.stack,
      });
    }),
  ]).catch(() => {
    // Ignore errors - already logged above
  });
}

/**
 * Main workspace webhook handler
 * Route: POST /api/:workspace_name/github/event
 */
router.post(
  '/event',
  (req, res, next) => {
    logger.http('🎯 [ROUTER] POST /event handler called', {
      path: req.path,
      params: req.params,
    });
    next();
  },
  webhookRateLimit,
  validateWorkspace,
  verifyWebhookSignature,
  async (req: WorkspaceWebhookRequest, res: Response, next: NextFunction) => {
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

      // Handle ping event
      if (event === 'ping' || event.toLowerCase() === 'ping') {
        await handlePingEvent(req, res);
        return;
      }

      // Handle pull request events
      if (event === 'pull_request') {
        await handlePullRequestEvent(req, res);
        return;
      }

      // Handle PR review events
      if (event === 'pull_request_review_comment' || event === 'pull_request_review') {
        await handlePRReviewEvent(req, res);
        return;
      }

      // Handle issue events
      if (event === 'issues') {
        await handleIssueEvent(req, res);
        return;
      }

      // Handle issue comment events
      if (event === 'issue_comment') {
        await handleIssueCommentEvent(req, res);
        return;
      }

      // Unknown event type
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
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (!res.headersSent) {
        next(toApiError(error, 'An error occurred processing the webhook', 500, 'WEBHOOK_HANDLER_ERROR'));
      }
    }
  }
);

export default router;
