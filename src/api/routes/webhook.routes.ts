/**
 * Webhook Routes
 * Handles GitHub webhook events following Express best practices
 */

import { Router, Request, Response, NextFunction } from 'express';
import { config } from '../../config/index.js';
import { verifyGitHubWebhook } from '../../utils/webhook-verification.js';
import { webhookRateLimit } from '../../middleware/security.middleware.js';
import {
  startAgentWorkflowForIssue,
  handleIssueComment,
  handlePullRequest,
  handlePRReview,
  handleMentionCommandFromIssueComment,
} from '../../webhook-server.js';

const router = Router();

/**
 * Webhook signature verification middleware
 * Must be applied before body parsing
 */
function verifyWebhookSignature(
  req: Request & { rawBody?: Buffer },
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

  const isValid = verifyGitHubWebhook(
    rawBody,
    signature,
    config.githubWebhookSecret
  );

  if (!isValid) {
    console.error('❌ Webhook signature verification failed - rejecting request');
    res.status(401).json({
      error: 'Invalid webhook signature',
      message: 'Request signature does not match expected signature. Please verify GITHUB_WEBHOOK_SECRET is set correctly.',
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
 * Webhook event type guard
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
 * Handle GitHub ping event
 */
async function handlePingEvent(req: Request, res: Response): Promise<void> {
  const deliveryId = req.headers['x-github-delivery'] || req.headers['X-GitHub-Delivery'];
  const hookId = req.headers['x-github-hook-id'] || req.headers['X-GitHub-Hook-ID'];
  
  console.log('✅ GitHub connection verified.');
  console.log(`📦 Delivery ID: ${deliveryId || '(none)'}`);
  console.log(`🔗 Hook ID: ${hookId || '(none)'}`);
  
  res.status(200).json({
    status: 'ok',
    message: 'pong',
    deliveryId: Array.isArray(deliveryId) ? deliveryId[0] : deliveryId,
    hookId: Array.isArray(hookId) ? hookId[0] : hookId,
  });
}

/**
 * Handle pull request events
 */
async function handlePullRequestEvent(
  req: Request<Record<string, string>, unknown, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, pull_request, repository } = req.body;
  const repo = repository?.full_name;

  if (!repo || !pull_request) {
    console.warn('⚠️ Pull request event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  console.log(`📥 Received pull_request event: ${action}`);
  
  // Respond immediately (202 Accepted)
  res.status(202).json({
    status: 'accepted',
    message: 'Processing PR event...',
  });

  // Process asynchronously
  handlePullRequest(repo, pull_request, action || 'unknown').catch((err: Error) => {
    console.error('❌ Unhandled error in handlePullRequest:', err);
  });
}

/**
 * Handle PR review events
 */
async function handlePRReviewEvent(
  req: Request<Record<string, string>, unknown, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, pull_request, repository, comment, review } = req.body;
  const repo = repository?.full_name;

  if (!repo || !pull_request) {
    console.warn('⚠️ PR review event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  console.log(`📥 Received PR review event: ${action}`);
  
  // Respond immediately
  res.status(202).json({
    status: 'accepted',
    message: 'Processing PR review...',
  });

  // Process asynchronously
  const reviewComment = comment || review || req.body;
  
  Promise.all([
    Promise.resolve(handleMentionCommandFromIssueComment({
      repo,
      issue: { number: pull_request.number, pull_request: {} },
      comment: reviewComment,
    })).catch((err: Error) => {
      console.error('❌ Unhandled error in mention-command handler (PR review event):', err);
    }),
    Promise.resolve(handlePRReview(repo, pull_request, req.body)).catch((err: Error) => {
      console.error('❌ Unhandled error in handlePRReview:', err);
    }),
  ]).catch(() => {
    // Ignore errors - already logged above
  });
}

/**
 * Handle issue events
 */
async function handleIssueEvent(
  req: Request<Record<string, string>, unknown, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, issue, repository, label } = req.body;
  const repo = repository?.full_name;
  const issueNum = issue?.number;

  if (!repository || !issue || !issueNum) {
    console.log(`⚠️ Event ignored: missing repository (${!!repository}) or issue (${!!issue})`);
    res.status(200).json({
      status: 'ignored',
      message: 'Event ignored (missing repository/issue data)',
    });
    return;
  }

  console.log(`✅ Processing event for ${repo}#${issueNum}`);

  // Handle issue opened
  if (action === 'opened') {
    console.log(`ℹ️ Issue opened ${repo}#${issueNum} - waiting for readiness label (ready/agent:ready/ready:agent).`);
    res.status(200).json({
      status: 'ok',
      message: 'Issue opened; waiting for readiness label.',
    });
    return;
  }

  // Handle issue labeled
  if (action === 'labeled') {
    const labelName = label?.name?.toLowerCase() || '';
    console.log(`🏷️ Issue labeled: ${labelName}`);

    const triggerLabels = ['ready', 'agent:ready', 'ready:agent'];
    const isTrigger = triggerLabels.some((lbl) => labelName === lbl);

    if (!isTrigger) {
      console.log(`ℹ️ Label ${labelName} is not a trigger label; skipping.`);
      res.status(200).json({
        status: 'ignored',
        message: 'Label not a trigger.',
      });
      return;
    }

    // Respond immediately
    res.status(202).json({
      status: 'accepted',
      message: 'Starting agent workflow from label...',
    });

    // Process asynchronously
    startAgentWorkflowForIssue(repo!, issueNum, issue)
      .then(async (workflowId) => {
        try {
          const { githubService } = await import('../../services/github.js');
          await githubService.postComment(
            repo!,
            issueNum,
            `🤖 **Agent Workflow Started**\n\nWorkflow ID: \`${workflowId}\`\nLabel: \`${labelName}\``
          );
        } catch (commentError: any) {
          console.warn('⚠️ Could not post start comment:', commentError);
        }
      })
      .catch(async (err: Error) => {
        console.error('❌ Unhandled error starting workflow (labeled):', err);
        try {
          const { githubService } = await import('../../services/github.js');
          await githubService.postErrorComment(repo!, issueNum, err);
        } catch (commentError: any) {
          console.error('❌ Failed to post error comment:', commentError);
        }
      });

    return;
  }

  // Unknown issue action
  res.status(200).json({
    status: 'ignored',
    message: `Issue action '${action}' not handled`,
  });
}

/**
 * Handle issue comment events
 */
async function handleIssueCommentEvent(
  req: Request<Record<string, string>, unknown, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, issue, comment, repository } = req.body;
  const repo = repository?.full_name;
  const issueNum = issue?.number;

  if (!repo || !issueNum || !comment) {
    console.warn('⚠️ Issue comment event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository, issue, or comment data is missing',
    });
    return;
  }

  console.log(`📨 Received issue_comment event: ${action} for ${repo}#${issueNum}`);
  
  // Respond immediately
  res.status(202).json({
    status: 'accepted',
    message: 'Updating agent...',
  });

  // Process asynchronously
  Promise.all([
    Promise.resolve(handleMentionCommandFromIssueComment({ repo, issue, comment })).catch((err: Error) => {
      console.error('❌ Unhandled error in mention-command handler (issue_comment):', err);
    }),
    Promise.resolve(handleIssueComment(repo, issueNum, comment)).catch((err: Error) => {
      console.error('❌ Unhandled error in handleIssueComment:', err);
      console.error('Error stack:', (err as any).stack);
    }),
  ]).catch(() => {
    // Ignore errors - already logged above
  });
}

/**
 * Main webhook handler
 * Route is mounted at /github/event in server.ts
 */
router.post(
  '/',
  webhookRateLimit,
  verifyWebhookSignature,
  async (req: Request<Record<string, string>, unknown, GitHubWebhookPayload>, res: Response, next: NextFunction) => {
    try {
      const eventHeader = req.headers['x-github-event'] || req.headers['X-GitHub-Event'];
      const event = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;

      if (!event) {
        console.warn('⚠️ Webhook request missing X-GitHub-Event header');
        res.status(400).json({
          error: 'Missing event type',
          message: 'X-GitHub-Event header is required',
        });
        return;
      }

      console.log(`📥 Received webhook event: ${event}`);

      // Handle ping event
      if (event === 'ping' || event.toLowerCase() === 'ping') {
        handlePingEvent(req, res);
        return;
      }

      // Handle pull request events
      if (event === 'pull_request') {
        handlePullRequestEvent(req, res);
        return;
      }

      // Handle PR review events
      if (event === 'pull_request_review_comment' || event === 'pull_request_review') {
        handlePRReviewEvent(req, res);
        return;
      }

      // Handle issue events
      if (event === 'issues') {
        handleIssueEvent(req, res);
        return;
      }

      // Handle issue comment events
      if (event === 'issue_comment') {
        handleIssueCommentEvent(req, res);
        return;
      }

      // Unknown event type
      console.log(`⚠️ Unknown event type: ${event}`);
      res.status(200).json({
        status: 'ignored',
        message: `Event type '${event}' not handled`,
      });
    } catch (error: any) {
      console.error('❌ Error handling webhook:', error);
      
      // Don't call next() if response already sent
      if (!res.headersSent) {
        res.status(500).json({
          error: 'Internal server error',
          message: process.env.NODE_ENV === 'development' ? error.message : 'An error occurred processing the webhook',
        });
      }
    }
  }
);

export default router;
