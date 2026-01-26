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
  process.stdout.write(`\n🔐 [VALIDATE] validateWorkspace middleware called!\n`);
  process.stdout.write(`   Path: ${req.path}\n`);
  process.stdout.write(`   Params: ${JSON.stringify(req.params)}\n`);
  const { workspace_name } = req.params;

  if (!workspace_name) {
    console.warn(`⚠️ [VALIDATE] Missing workspace_name in params`);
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
    console.warn(`⚠️ Workspace name sanitized: ${workspaceNameStr} -> ${sanitizedName}`);
  }

  // Resolve workspace path
  const workspacesDir = config.workspacesDir || '/workspaces';
  const workspacePath = path.join(workspacesDir, sanitizedName);

  try {
    // Try to get project from the workspace
    const projectData = await projectService.getProjectByWorkspace(workspacePath);

    if (!projectData) {
      process.stdout.write(`\n❌ [VALIDATE] Workspace not found or no project!\n`);
      process.stdout.write(`   Workspace path: ${workspacePath}\n`);
      process.stdout.write(`   Sanitized name: ${sanitizedName}\n`);
      console.warn(`⚠️ Workspace not found or no project: ${workspacePath}`);
      res.status(404).json({
        error: 'Workspace not found',
        message: `No project found for workspace: ${sanitizedName}`,
        workspace: sanitizedName,
      });
      return;
    }

    // Attach workspace context to request
    req.workspaceContext = {
      workspaceName: sanitizedName,
      workspacePath: projectData.project.workspacePath,
      projectId: projectData.project.id,
      projectName: projectData.project.name,
      githubRepo: projectData.project.githubRepo,
    };

    console.log(`✅ Workspace validated: ${sanitizedName} (project: ${projectData.project.name})`);
    next();
  } catch (error: any) {
    console.error(`❌ Error validating workspace ${sanitizedName}:`, error);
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
  const rawBody = req.body; // This is a Buffer from express.raw()

  if (!rawBody || !Buffer.isBuffer(rawBody)) {
    console.error('❌ Webhook body is not a Buffer - middleware configuration error');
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
    console.error('❌ Webhook signature verification failed - rejecting request');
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
  } catch (parseError: any) {
    console.error('❌ Failed to parse webhook body as JSON:', parseError);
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

  console.log(`✅ GitHub connection verified for workspace: ${workspaceContext?.workspaceName}`);
  console.log(`📦 Delivery ID: ${deliveryId || '(none)'}`);
  console.log(`🔗 Hook ID: ${hookId || '(none)'}`);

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
    console.warn('⚠️ Pull request event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  console.log(`📥 [${workspaceContext?.workspaceName}] Received pull_request event: ${action}`);

  // Respond immediately (202 Accepted)
  res.status(202).json({
    status: 'accepted',
    message: 'Processing PR event...',
    workspace: workspaceContext?.workspaceName,
  });

  // Process asynchronously with workspace context
  handlePullRequest(repo, pull_request, action || 'unknown').catch((err: Error) => {
    console.error(`❌ [${workspaceContext?.workspaceName}] Unhandled error in handlePullRequest:`, err);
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
    console.warn('⚠️ PR review event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  console.log(`📥 [${workspaceContext?.workspaceName}] Received PR review event: ${action}`);

  // Respond immediately
  res.status(202).json({
    status: 'accepted',
    message: 'Processing PR review...',
    workspace: workspaceContext?.workspaceName,
  });

  // Process asynchronously
  const reviewComment = comment || review || req.body;

  Promise.all([
    Promise.resolve(handleMentionCommandFromIssueComment({
      repo,
      issue: { number: pull_request.number, pull_request: {} },
      comment: reviewComment,
    })).catch((err: Error) => {
      console.error(`❌ [${workspaceContext?.workspaceName}] Error in mention-command handler:`, err);
    }),
    Promise.resolve(handlePRReview(repo, pull_request, req.body)).catch((err: Error) => {
      console.error(`❌ [${workspaceContext?.workspaceName}] Error in handlePRReview:`, err);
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
    console.log(`⚠️ [${workspaceContext?.workspaceName}] Event ignored: missing data`);
    res.status(200).json({
      status: 'ignored',
      message: 'Event ignored (missing repository/issue data)',
      workspace: workspaceContext?.workspaceName,
    });
    return;
  }

  console.log(`✅ [${workspaceContext?.workspaceName}] Processing event for ${repo}#${issueNum}`);

  // Handle issue opened
  if (action === 'opened') {
    console.log(`ℹ️ [${workspaceContext?.workspaceName}] Issue opened ${repo}#${issueNum}`);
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
    console.log(`🏷️ [${workspaceContext?.workspaceName}] Issue labeled: ${labelName}`);

    const triggerLabels = ['ready', 'agent:ready', 'ready:agent'];
    const isTrigger = triggerLabels.some((lbl) => labelName === lbl);

    if (!isTrigger) {
      console.log(`ℹ️ [${workspaceContext?.workspaceName}] Label ${labelName} is not a trigger`);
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
    startAgentWorkflowForIssue(repo!, issueNum, issue)
      .then(async (workflowId) => {
        try {
          const { githubService } = await import('../../services/github.js');
          await githubService.postComment(
            repo!,
            issueNum,
            `🤖 **Agent Workflow Started**\n\nWorkflow ID: \`${workflowId}\`\nWorkspace: \`${workspaceContext?.workspaceName}\`\nLabel: \`${labelName}\``
          );
        } catch (commentError: any) {
          console.warn(`⚠️ [${workspaceContext?.workspaceName}] Could not post start comment:`, commentError);
        }
      })
      .catch(async (err: Error) => {
        console.error(`❌ [${workspaceContext?.workspaceName}] Error starting workflow:`, err);
        try {
          const { githubService } = await import('../../services/github.js');
          await githubService.postErrorComment(repo!, issueNum, err);
        } catch (commentError: any) {
          console.error(`❌ [${workspaceContext?.workspaceName}] Failed to post error comment:`, commentError);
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
    console.warn(`⚠️ [${workspaceContext?.workspaceName}] Issue comment event missing required data`);
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository, issue, or comment data is missing',
    });
    return;
  }

  console.log(`📨 [${workspaceContext?.workspaceName}] Received issue_comment event: ${action} for ${repo}#${issueNum}`);

  // Respond immediately
  res.status(202).json({
    status: 'accepted',
    message: 'Updating agent...',
    workspace: workspaceContext?.workspaceName,
  });

  // Process asynchronously
  Promise.all([
    Promise.resolve(handleMentionCommandFromIssueComment({ repo, issue, comment })).catch((err: Error) => {
      console.error(`❌ [${workspaceContext?.workspaceName}] Error in mention-command handler:`, err);
    }),
    Promise.resolve(handleIssueComment(repo, issueNum, comment)).catch((err: Error) => {
      console.error(`❌ [${workspaceContext?.workspaceName}] Error in handleIssueComment:`, err);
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
    process.stdout.write(`\n🎯 [ROUTER] POST /event handler called!\n`);
    process.stdout.write(`   Path: ${req.path}\n`);
    process.stdout.write(`   Params: ${JSON.stringify(req.params)}\n`);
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
        console.warn(`⚠️ [${workspaceContext?.workspaceName}] Missing X-GitHub-Event header`);
        res.status(400).json({
          error: 'Missing event type',
          message: 'X-GitHub-Event header is required',
        });
        return;
      }

      console.log(`📥 [${workspaceContext?.workspaceName}] Received webhook event: ${event}`);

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
      console.log(`⚠️ [${workspaceContext?.workspaceName}] Unknown event type: ${event}`);
      res.status(200).json({
        status: 'ignored',
        message: `Event type '${event}' not handled`,
        workspace: workspaceContext?.workspaceName,
      });
    } catch (error: any) {
      console.error(`❌ [${req.workspaceContext?.workspaceName}] Error handling webhook:`, error);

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
