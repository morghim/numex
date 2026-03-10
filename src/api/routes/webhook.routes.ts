/**
 * Webhook Routes
 * Handles GitHub webhook events following Express best practices
 */

import { logger } from '../../utils/logger.js';
import { Router, Request, Response, NextFunction } from 'express';
import { config } from '../../config/index.js';
import { verifyGitHubWebhook } from '../../utils/webhook-verification.js';
import { webhookRateLimit } from '../../middleware/security.middleware.js';
import {
  startAgentWorkflowForIssue,
  handlePullRequest,
  handlePRReview,
  handleMentionCommandFromIssueComment,
  handleIssueComment,
} from '../../webhook/index.js';
import type { GitHubIssue, GitHubComment, GitHubPullRequest, GitHubWebhookPayload } from '../../webhook/index.js';
import { parseMentionCommand, isBotUser } from '../../webhook/utils/webhook.helpers.js';
import { GitHubEventAutomationRegistry } from '../../webhook/automation/registry.js';
import { registerAutomationHandlers } from '../../webhook/automation/route-handlers.js';
import { projectService } from '../../services/project.service.js';
import {
  maybeStartAutoPRReview,
  maybeStartSecurityScan,
  maybeStartDependencyAudit,
  maybeStartAutoFixOnReviewChanges,
  maybeStartAutoMergeOnApproval,
} from '../../webhook/automation/pr-automation.js';
import { maybeStartAutoPlanning, isAutoPlanLabel } from '../../webhook/automation/issue-automation.js';
import { getWorkspaceAutomationConfig } from '../../webhook/automation/workspace-config.js';

const router = Router();

/** Event-to-handler registry (Issue #88). Dispatch via registry instead of if/else. */
const webhookRegistry = new GitHubEventAutomationRegistry();
webhookRegistry.register('pull_request', handlePullRequestEvent);
webhookRegistry.register('pull_request_review', handlePRReviewEvent);
webhookRegistry.register('pull_request_review_comment', handlePRReviewEvent);
webhookRegistry.register('issues', handleIssueEvent);
webhookRegistry.register('issue_comment', handleIssueCommentEvent);
registerAutomationHandlers(webhookRegistry);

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
    logger.error('❌ Webhook body is not a Buffer - middleware configuration error');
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
    logger.error('❌ Webhook signature verification failed - rejecting request');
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
    logger.error('❌ Failed to parse webhook body as JSON:', parseError);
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
async function handlePingEvent(req: Request, res: Response): Promise<void> {
  const deliveryId = req.headers['x-github-delivery'] || req.headers['X-GitHub-Delivery'];
  const hookId = req.headers['x-github-hook-id'] || req.headers['X-GitHub-Hook-ID'];
  
  logger.info('✅ GitHub connection verified.');
  logger.info(`📦 Delivery ID: ${deliveryId || '(none)'}`);
  logger.info(`🔗 Hook ID: ${hookId || '(none)'}`);
  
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
  const { action, pull_request, repository } = req.body ?? {};
  const repo = repository?.full_name;

  if (!repo || !pull_request) {
    logger.warn('⚠️ Pull request event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  logger.info(`📥 Received pull_request event: ${action}`);
  
  // Respond immediately (202 Accepted)
  res.status(202).json({
    status: 'accepted',
    message: 'Processing PR event...',
  });

  // Process asynchronously: resolve workspace for global webhook so automation can run
  (async () => {
    const prNumber = (pull_request as GitHubPullRequest).number;
    const act = action || 'unknown';
    handlePullRequest(repo, pull_request as GitHubPullRequest, act).catch((err: Error) => {
      logger.error('❌ Unhandled error in handlePullRequest:', err);
    });
    const workspacePath = (await projectService.getProjectByGithubRepo(repo))?.project.workspacePath ?? undefined;
    if (workspacePath) {
      maybeStartAutoPRReview(repo, prNumber, act, workspacePath).catch((err: Error) => {
        logger.error('❌ Unhandled error in maybeStartAutoPRReview', { error: err.message });
      });
      maybeStartSecurityScan(repo, prNumber, act, workspacePath).catch((err: Error) => {
        logger.error('❌ Unhandled error in maybeStartSecurityScan', { error: err.message });
      });
      maybeStartDependencyAudit(repo, prNumber, act, workspacePath).catch((err: Error) => {
        logger.error('❌ Unhandled error in maybeStartDependencyAudit', { error: err.message });
      });
    }
  })();
}

/**
 * Handle PR review events
 */
async function handlePRReviewEvent(
  req: Request<Record<string, string>, unknown, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, pull_request, repository, comment, review } = req.body ?? {};
  const repo = repository?.full_name;

  if (!repo || !pull_request) {
    logger.warn('⚠️ PR review event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository or pull_request data is missing',
    });
    return;
  }

  logger.info(`📥 Received PR review event: ${action}`);
  
  // Respond immediately
  res.status(202).json({
    status: 'accepted',
    message: 'Processing PR review...',
  });

  // Process asynchronously
  const reviewComment = comment || review || req.body;
  const prNumber = (pull_request as GitHubPullRequest).number;
  const reviewPayload = (req.body as { review?: { state?: string; user?: { login?: string; type?: string } } })?.review;

  (async () => {
    const workspacePath = (await projectService.getProjectByGithubRepo(repo))?.project.workspacePath ?? undefined;
    await Promise.all([
      Promise.resolve(handleMentionCommandFromIssueComment({
        repo,
        issue: { number: prNumber, pull_request: {} } as GitHubIssue,
        comment: reviewComment as GitHubComment,
      })).catch((err: Error) => {
        logger.error('❌ Unhandled error in mention-command handler (PR review event):', err);
      }),
      Promise.resolve(handlePRReview(repo, pull_request as GitHubPullRequest, req.body as Record<string, unknown>)).catch((err: Error) => {
        logger.error('❌ Unhandled error in handlePRReview:', err);
      }),
      (req.body as { action?: string }).action === 'submitted' && reviewPayload && workspacePath
        ? Promise.all([
            maybeStartAutoFixOnReviewChanges(repo, prNumber, reviewPayload, workspacePath, isBotUser).catch((err: Error) => {
              logger.error('❌ Unhandled error in maybeStartAutoFixOnReviewChanges', { error: err.message });
            }),
            maybeStartAutoMergeOnApproval(repo, prNumber, reviewPayload, workspacePath).catch((err: Error) => {
              logger.error('❌ Unhandled error in maybeStartAutoMergeOnApproval', { error: err.message });
            }),
          ])
        : Promise.resolve(),
    ]);
  })().catch(() => {});
}

/**
 * Handle issue events
 */
async function handleIssueEvent(
  req: Request<Record<string, string>, unknown, GitHubWebhookPayload>,
  res: Response
): Promise<void> {
  const { action, issue, repository, label } = req.body ?? {};
  const repo = repository?.full_name;
  const issueNum = issue?.number;

  if (!repository || !issue || !issueNum) {
    logger.info(`⚠️ Event ignored: missing repository (${!!repository}) or issue (${!!issue})`);
    res.status(200).json({
      status: 'ignored',
      message: 'Event ignored (missing repository/issue data)',
    });
    return;
  }

  logger.info(`✅ Processing event for ${repo}#${issueNum}`);

  // Handle issue opened
  if (action === 'opened') {
    const workspacePath = (await projectService.getProjectByGithubRepo(repo!))?.project.workspacePath ?? undefined;
    const automationConfig = workspacePath ? await getWorkspaceAutomationConfig(workspacePath) : null;
    const willAutoPlan = automationConfig?.autoPlanOnIssueOpen === true && !!workspacePath;

    if (willAutoPlan) {
      res.status(202).json({
        status: 'accepted',
        message: 'Issue opened; auto-planning started.',
      });
      maybeStartAutoPlanning(repo!, issueNum, issue as { title?: string; body?: string; number?: number }, workspacePath).catch((err: Error) => {
        logger.error('❌ Unhandled error in maybeStartAutoPlanning', { error: err.message });
      });
    } else {
      res.status(200).json({
        status: 'ok',
        message: 'Issue opened; waiting for readiness label.',
      });
    }
    return;
  }

  // Handle issue labeled
  if (action === 'labeled') {
    const labelName = label?.name?.toLowerCase() || '';
    logger.info(`🏷️ Issue labeled: ${labelName}`);

    const triggerLabels = ['ready', 'agent:ready', 'ready:agent'];
    const isTrigger = triggerLabels.some((lbl) => labelName === lbl);

    if (isTrigger) {
      res.status(202).json({
        status: 'accepted',
        message: 'Starting agent workflow from label...',
      });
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
            logger.warn('⚠️ Could not post start comment:', commentError);
          }
        })
        .catch(async (err: Error) => {
          logger.error('❌ Unhandled error starting workflow (labeled):', err);
          try {
            const { githubService } = await import('../../services/github.js');
            await githubService.postErrorComment(repo!, issueNum, err);
          } catch (commentError: unknown) {
            logger.error('❌ Failed to post error comment:', commentError);
          }
        });
      return;
    }

    const workspacePath = (await projectService.getProjectByGithubRepo(repo!))?.project.workspacePath ?? undefined;
    const automationConfig = workspacePath ? await getWorkspaceAutomationConfig(workspacePath) : null;
    if (automationConfig && isAutoPlanLabel(labelName, automationConfig)) {
      res.status(202).json({
        status: 'accepted',
        message: 'Starting auto-planning from label...',
      });
      maybeStartAutoPlanning(repo!, issueNum, issue as { title?: string; body?: string; number?: number }, workspacePath).catch((err: Error) => {
        logger.error('❌ Unhandled error in maybeStartAutoPlanning (labeled)', { error: err.message });
      });
      return;
    }

    res.status(200).json({
      status: 'ignored',
      message: 'Label not a trigger.',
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
  const { action, issue, comment, repository } = req.body ?? {};
  const repo = repository?.full_name;
  const issueNum = issue?.number;

  if (!repo || !issueNum || !comment) {
    logger.warn('⚠️ Issue comment event missing required data');
    res.status(400).json({
      error: 'Missing required data',
      message: 'Repository, issue, or comment data is missing',
    });
    return;
  }

  logger.info(`📨 Received issue_comment event: ${action} for ${repo}#${issueNum}`);
  
  // Respond immediately
  res.status(202).json({
    status: 'accepted',
    message: 'Updating agent...',
  });

  // Process asynchronously
  // Supported commands include /plan, /proceed-to-plan (Issue #90), /review, /fix, etc. (see webhook.helpers.parseMentionCommand).
  const mentionCmd = parseMentionCommand((comment as GitHubComment)?.body);
  if (!mentionCmd) {
    // Discussion phase (Issue #90): when enabled, route non-command comments to Q&A agent.
    if (config.enableDiscussionQa) {
      logger.info(`💬 Discussion Q&A: processing non-command comment for ${repo}#${issueNum}`);
      Promise.resolve(handleIssueComment(repo, issueNum, comment as GitHubComment)).catch((err: Error) => {
        logger.error('❌ Unhandled error in issue-comment (Q&A) handler:', err);
      });
    } else {
      logger.info(`ℹ️ Ignoring non-command issue comment for ${repo}#${issueNum} (ENABLE_DISCUSSION_QA=false)`);
    }
    return;
  }

  Promise.resolve(handleMentionCommandFromIssueComment({
    repo,
    issue: issue as GitHubIssue,
    comment: comment as GitHubComment,
  })).catch((err: Error) => {
    logger.error('❌ Unhandled error in mention-command handler (issue_comment):', err);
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
  async (req: Request<Record<string, string>, unknown, GitHubWebhookPayload>, res: Response, _next: NextFunction) => {
    try {
      const eventHeader = req.headers['x-github-event'] || req.headers['X-GitHub-Event'];
      const event = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;

      if (!event) {
        logger.warn('⚠️ Webhook request missing X-GitHub-Event header');
        res.status(400).json({
          error: 'Missing event type',
          message: 'X-GitHub-Event header is required',
        });
        return;
      }

      logger.info(`📥 Received webhook event: ${event}`);

      // Handle ping event (no registry)
      if (event === 'ping' || event.toLowerCase() === 'ping') {
        handlePingEvent(req, res);
        return;
      }

      // Dispatch by event type via registry (Issue #88)
      const handled = await webhookRegistry.handle(event, req, res);
      if (handled) {
        return;
      }

      logger.info(`⚠️ Unknown event type: ${event}`);
      res.status(200).json({
        status: 'ignored',
        message: `Event type '${event}' not handled`,
      });
    } catch (error: unknown) {
      logger.error('❌ Error handling webhook:', error);
      
      // Don't call next() if response already sent
      if (!res.headersSent) {
        res.status(500).json({
          error: 'Internal server error',
          message: process.env.NODE_ENV === 'development' ? (error as Error).message : 'An error occurred processing the webhook',
        });
      }
    }
  }
);

export default router;
