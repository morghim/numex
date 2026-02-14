/**
 * Route handlers for workflow_run and check_suite (Issue #88).
 * Used by webhook and workspace-webhook routes to dispatch via registry.
 */

import type { Request, Response } from 'express';
import { logger } from '../../utils/logger.js';
import type { WebhookRouteHandler } from './registry.js';
import {
  handleWorkflowRunCompleted,
  handleCheckSuiteCompleted,
} from './handlers/action-failure-to-issue.handler.js';

/** Request that may have workspace context (workspace-webhook). */
interface RequestWithWorkspace extends Request {
  workspaceContext?: { workspacePath?: string };
}

export function createWorkflowRunRouteHandler(): WebhookRouteHandler {
  return async (req: Request, res: Response) => {
    res.status(202).json({
      status: 'accepted',
      message: 'Processing workflow_run...',
    });
    const workspacePath = (req as RequestWithWorkspace).workspaceContext?.workspacePath;
    handleWorkflowRunCompleted(req.body, workspacePath).catch((err: Error) => {
      logger.error('❌ Unhandled error in workflow_run automation:', err);
    });
  };
}

export function createCheckSuiteRouteHandler(): WebhookRouteHandler {
  return async (req: Request, res: Response) => {
    res.status(202).json({
      status: 'accepted',
      message: 'Processing check_suite...',
    });
    const workspacePath = (req as RequestWithWorkspace).workspaceContext?.workspacePath;
    handleCheckSuiteCompleted(req.body, workspacePath).catch((err: Error) => {
      logger.error('❌ Unhandled error in check_suite automation:', err);
    });
  };
}
