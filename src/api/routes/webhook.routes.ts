/**
 * Webhook Routes
 * Handles GitHub webhook events following Express best practices
 */

import { Router, Request, Response, NextFunction } from 'express';
import { config } from '../../config/index.js';
import { verifyGitHubWebhook } from '../../utils/webhook-verification.js';
import { webhookRateLimit } from '../../middleware/security.middleware.js';
import { logger } from '../../utils/logger.js';
import { toApiError } from '../../utils/errors.js';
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
    logger.error('Webhook body is not a Buffer - middleware configuration error');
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
    logger.error('Webhook signature verification failed - rejecting request');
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
  } catch (parseError: unknown) {
    logger.error('Failed to parse webhook body as JSON', {
      error: parseError instanceof Error ? parseError.message : String(parseError),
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
  
  logger.info('GitHub connection verified', { deliveryId: deliveryId || '(none)', hookId: hookId || '(none)' });
  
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
  req: Request<{}, {}, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, pull_request, repository } = req.body;
  const repo = repository?.full_name;

  if (!repo || !pull_request) {
    logger.warn('Pull request event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  logger.info('Received pull_request event', { action });
  
  // Respond immediately (202 Accepted)
  res.status(202).json({
    status: 'accepted',
    message: 'Processing PR event...',
  });

  // Process asynchronously
  handlePullRequest(repo, pull_request, action || 'unknown').catch((err: Error) => {
    logger.error('Unhandled error in handlePullRequest', { error: err.message, stack: err.stack });
  });
}

/**
 * Handle PR review events
 */
async function handlePRReviewEvent(
  req: Request<{}, {}, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, pull_request, repository, comment, review } = req.body;
  const repo = repository?.full_name;

  if (!repo || !pull_request) {
    logger.warn('PR review event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  logger.info('Received PR review event', { action });
  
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
      logger.error('Unhandled error in mention-command handler (PR review event)', { error: err.message });
    }),
    Promise.resolve(handlePRReview(repo, pull_request, req.body)).catch((err: Error) => {
      logger.error('Unhandled error in handlePRReview', { error: err.message });
    }),
  ]).catch(() => {
    // Ignore errors - already logged above
  });
}

/**
 * Handle issue events
 */
async function handleIssueEvent(
  req: Request<{}, {}, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, issue, repository, label } = req.body;
  const repo = repository?.full_name;
  const issueNum = issue?.number;

  if (!repository || !issue || !issueNum) {
    logger.info('Event ignored: missing repository or issue', { hasRepository: !!repository, hasIssue: !!issue });
    res.status(200).json({
      status: 'ignored',
      message: 'Event ignored (missing repository/issue data)',
    });
    return;
  }

  logger.info('Processing event for issue', { repo, issueNum });

  // Handle issue opened
  if (action === 'opened') {
    logger.info('Issue opened - waiting for readiness label', { repo, issueNum });
    res.status(200).json({
      status: 'ok',
      message: 'Issue opened; waiting for readiness label.',
    });
    return;
  }

  // Handle issue labeled
  if (action === 'labeled') {
    const labelName = label?.name?.toLowerCase() || '';
    logger.info('Issue labeled', { repo, issueNum, labelName });

    const triggerLabels = ['ready', 'agent:ready', 'ready:agent'];
    const isTrigger = triggerLabels.some((lbl) => labelName === lbl);

    if (!isTrigger) {
      logger.info('Label is not a trigger label; skipping', { labelName });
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
        } catch (commentError: unknown) {
          logger.warn('Could not post start comment', {
            error: commentError instanceof Error ? commentError.message : String(commentError),
          });
        }
      })
      .catch(async (err: Error) => {
        logger.error('Unhandled error starting workflow (labeled)', { error: err.message, stack: err.stack });
        try {
          const { githubService } = await import('../../services/github.js');
          await githubService.postErrorComment(repo!, issueNum, err);
        } catch (commentError: unknown) {
          logger.error('Failed to post error comment', {
            error: commentError instanceof Error ? commentError.message : String(commentError),
          });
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
  req: Request<{}, {}, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, issue, comment, repository } = req.body;
  const repo = repository?.full_name;
  const issueNum = issue?.number;

  if (!repo || !issueNum || !comment) {
    logger.warn('Issue comment event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository, issue, or comment data is missing',
    });
    return;
  }

  logger.info('Received issue_comment event', { action, repo, issueNum });
  
  // Respond immediately
  res.status(202).json({
    status: 'accepted',
    message: 'Updating agent...',
  });

  // Process asynchronously
  Promise.all([
    Promise.resolve(handleMentionCommandFromIssueComment({ repo, issue, comment })).catch((err: Error) => {
      logger.error('Unhandled error in mention-command handler (issue_comment)', { error: err.message, stack: err.stack });
    }),
    Promise.resolve(handleIssueComment(repo, issueNum, comment)).catch((err: Error) => {
      logger.error('Unhandled error in handleIssueComment', { error: err.message, stack: err.stack });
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
  async (req: Request<{}, {}, GitHubWebhookPayload>, res: Response, next: NextFunction) => {
    try {
      const eventHeader = req.headers['x-github-event'] || req.headers['X-GitHub-Event'];
      const event = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;

      if (!event) {
        logger.warn('Webhook request missing X-GitHub-Event header');
        res.status(400).json({
          error: 'Missing event type',
          message: 'X-GitHub-Event header is required',
        });
        return;
      }

      logger.info('Received webhook event', { event });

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
      logger.info('Unknown event type', { event });
      res.status(200).json({
        status: 'ignored',
        message: `Event type '${event}' not handled`,
      });
    } catch (error: unknown) {
      const apiErr = toApiError(error, 'An error occurred processing the webhook', 500, 'WEBHOOK_HANDLER_ERROR');
      logger.error('Error handling webhook', {
        message: apiErr.message,
        stack: error instanceof Error ? error.stack : undefined,
      });
      if (!res.headersSent) {
        next(apiErr);
      }
    }
  }
);

export default router;
