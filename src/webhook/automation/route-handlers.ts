/**
 * Route handlers for workflow_run and check_suite (Issue #88).
 * Used by webhook and workspace-webhook routes to dispatch via registry.
 * Payloads are typed with @octokit/webhooks-types (WorkflowRunCompletedEvent, CheckSuiteCompletedEvent).
 */

import type { Request, Response } from 'express';
import type { WorkflowRunCompletedEvent, CheckSuiteCompletedEvent } from '@octokit/webhooks-types';
import { logger } from '../../utils/logger.js';
import type { GitHubEventAutomationRegistry, WebhookRouteHandler } from './registry.js';
import {
  handleWorkflowRunCompleted,
  handleCheckSuiteCompleted,
} from './handlers/action-failure-to-issue.handler.js';

/** Request that may have workspace context (workspace-webhook). */
interface RequestWithWorkspace extends Request {
  workspaceContext?: { workspacePath?: string };
}

type AsyncPayloadHandler = (payload: unknown, workspacePath?: string) => Promise<void>;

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
    handler(payload, workspacePath).catch((err: Error) => {
      logger.error(`❌ Unhandled error in ${eventType} automation:`, err);
    });
  };
}

export function createWorkflowRunRouteHandler(): WebhookRouteHandler {
  return createAsyncEventRouteHandler('workflow_run', handleWorkflowRunCompleted);
}

export function createCheckSuiteRouteHandler(): WebhookRouteHandler {
  return createAsyncEventRouteHandler('check_suite', handleCheckSuiteCompleted);
}

/**
 * Registers workflow_run and check_suite automation handlers on the given registry.
 * Use from webhook.routes and workspace-webhook.routes to avoid duplicating registration.
 */
export function registerAutomationHandlers(registry: GitHubEventAutomationRegistry): void {
  registry.register('workflow_run', createWorkflowRunRouteHandler());
  registry.register('check_suite', createCheckSuiteRouteHandler());
}
