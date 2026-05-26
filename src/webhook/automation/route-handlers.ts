/**
 * Route handlers for workflow_run and check_suite (Issue #88).
 * Used by webhook and workspace-webhook routes to dispatch via registry.
 * Payloads are typed with @octokit/webhooks-types.
 */

import type { Request, Response } from 'express';
import { logger } from '../../utils/logger.js';
import type { AsyncPayloadHandler } from './types.js';
import type { GitHubEventAutomationRegistry, WebhookRouteHandler } from './registry.js';
import {
  handleWorkflowRunCompleted,
  handleCheckSuiteCompleted,
} from './handlers/action-failure-to-issue.handler.js';
import { handleContainerScanOnBuild } from './handlers/container-scan-on-build.handler.js';
import { handlePushForSecretsScan } from './handlers/push-secrets-scan.handler.js';
import {
  handleWorkflowRunCIFailureAutoFix,
  handleCheckSuiteCIFailureAutoFix,
} from './handlers/ci-failure-auto-fix.handler.js';
import { handleDiscussionAutoDiscover } from './handlers/discussion-automation.handler.js';

/** Request that may have workspace context (workspace-webhook). */
interface RequestWithWorkspace extends Request {
  workspaceContext?: { workspacePath?: string };
}

/**
 * Creates a 202-accepted route handler that runs the given async handler in the background.
 * Logs unhandled errors and never throws.
 */
function createAsyncEventRouteHandler(
  eventType: string,
  handler: AsyncPayloadHandler
): WebhookRouteHandler {
  return async (req: Request, res: Response) => {
    res.status(202).json({
      status: 'accepted',
      message: `Processing ${eventType}...`,
    });
    const workspacePath = (req as RequestWithWorkspace).workspaceContext?.workspacePath;
    const payload = req.body;
    void Promise.resolve(handler(payload, workspacePath)).catch((err: Error) => {
      logger.error(`❌ Unhandled error in ${eventType} automation:`, err);
    });
  };
}

async function handleWorkflowRun(payload: unknown, workspacePath?: string): Promise<void> {
  await handleWorkflowRunCompleted(payload, workspacePath);
  await handleContainerScanOnBuild(payload, workspacePath);
  await handleWorkflowRunCIFailureAutoFix(payload, workspacePath);
}

export function createWorkflowRunRouteHandler(): WebhookRouteHandler {
  return createAsyncEventRouteHandler('workflow_run', handleWorkflowRun);
}

async function handleCheckSuite(payload: unknown, workspacePath?: string): Promise<void> {
  await handleCheckSuiteCompleted(payload, workspacePath);
  await handleCheckSuiteCIFailureAutoFix(payload, workspacePath);
}

export function createCheckSuiteRouteHandler(): WebhookRouteHandler {
  return createAsyncEventRouteHandler('check_suite', handleCheckSuite);
}

export function createPushRouteHandler(): WebhookRouteHandler {
  return createAsyncEventRouteHandler('push', handlePushForSecretsScan);
}

export function createDiscussionRouteHandler(): WebhookRouteHandler {
  return createAsyncEventRouteHandler('discussion', handleDiscussionAutoDiscover);
}

export function createDiscussionCommentRouteHandler(): WebhookRouteHandler {
  return createAsyncEventRouteHandler('discussion_comment', handleDiscussionAutoDiscover);
}

/**
 * Registers workflow_run, check_suite, push, discussion, and discussion_comment automation handlers on the given registry.
 * Use from webhook.routes and workspace-webhook.routes to avoid duplicating registration.
 */
export function registerAutomationHandlers(registry: GitHubEventAutomationRegistry): void {
  registry.register('workflow_run', createWorkflowRunRouteHandler());
  registry.register('check_suite', createCheckSuiteRouteHandler());
  registry.register('push', createPushRouteHandler());
  registry.register('discussion', createDiscussionRouteHandler());
  registry.register('discussion_comment', createDiscussionCommentRouteHandler());
}
