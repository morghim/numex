/**
 * Workflow Routes
 * Handles Temporal workflow monitoring and management
 */

import { logger } from '../../utils/logger.js';
import { Router, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { createTemporalClient } from '../../temporal/client.js';

function getWorkflowTypeName(description: { workflowType?: { name?: string } | string }): string {
  const wt = description.workflowType;
  if (wt && typeof wt === 'object' && wt.name) return wt.name;
  return typeof wt === 'string' ? wt : 'unknown';
}

/** Normalize workflowId from params (array or string); exported for tests */
export function normalizeWorkflowIdParam(params: { workflowId?: string | string[] } | undefined): string | undefined {
  const raw = params?.workflowId;
  return Array.isArray(raw) ? raw[0] : raw;
}

function getRequiredWorkflowId(params: { workflowId?: string | string[] } | undefined): string | undefined {
  const workflowId = normalizeWorkflowIdParam(params);
  return workflowId && workflowId.trim() ? workflowId : undefined;
}

const router = Router();

/**
 * GET /api/workflows
 * List all workflows
 */
router.get(
  '/',
  authenticate,
  auditLog('list_workflows'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { limit = 50 } = req.query;

      // List workflows from Temporal
      const workflows: unknown[] = [];
      
      // Note: Temporal doesn't have a direct "list all workflows" API
      // This would typically require querying your database or using workflow search
      // For now, we'll return a placeholder structure
      
      res.json({
        workflows,
        pagination: {
          limit: parseInt(limit as string, 10),
          total: workflows.length,
        },
      });
    } catch (error: unknown) {
      logger.error('Error listing workflows:', error);
      res.status(500).json({ error: 'Failed to list workflows', message: (error as Error).message });
    }
  }
);

/**
 * GET /api/workflows/:workflowId
 * Get workflow by ID
 */
router.get(
  '/:workflowId',
  authenticate,
  auditLog('get_workflow'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workflowId = getRequiredWorkflowId(req.params);
      if (!workflowId) {
        return res.status(400).json({ error: 'Workflow ID is required' });
      }

      const temporalClient = await createTemporalClient();

      // Get workflow description
      const handle = temporalClient.workflow.getHandle(workflowId);
      const description = await handle.describe();

      // Get workflow history (optional, can be expensive)
      const history = req.query.includeHistory === 'true' 
        ? await handle.fetchHistory()
        : undefined;

      res.json({
        workflow: {
          id: workflowId,
          workflowType: getWorkflowTypeName(description as { workflowType?: { name?: string } | string }),
          status: description.status.name,
          runId: description.runId,
          startTime: description.startTime,
          closeTime: description.closeTime,
          executionTime: description.closeTime 
            ? description.closeTime.getTime() - description.startTime.getTime()
            : undefined,
          history,
        },
      });
    } catch (error: unknown) {
      logger.error('Error getting workflow:', error);
      if ((error as Error).message?.includes('not found')) {
        return res.status(404).json({ error: 'Workflow not found' });
      }
      res.status(500).json({ error: 'Failed to get workflow', message: (error as Error).message });
    }
  }
);

/**
 * GET /api/workflows/:workflowId/status
 * Get workflow status
 */
router.get(
  '/:workflowId/status',
  authenticate,
  auditLog('get_workflow_status'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workflowId = getRequiredWorkflowId(req.params);
      if (!workflowId) {
        return res.status(400).json({ error: 'Workflow ID is required' });
      }

      const temporalClient = await createTemporalClient();

      const handle = temporalClient.workflow.getHandle(workflowId);
      const description = await handle.describe();

      res.json({
        status: description.status.name,
        workflowType: getWorkflowTypeName(description as { workflowType?: { name?: string } | string }),
        startTime: description.startTime,
        closeTime: description.closeTime,
      });
    } catch (error: unknown) {
      logger.error('Error getting workflow status:', error);
      if ((error as Error).message?.includes('not found')) {
        return res.status(404).json({ error: 'Workflow not found' });
      }
      res.status(500).json({ error: 'Failed to get workflow status', message: (error as Error).message });
    }
  }
);

/**
 * POST /api/workflows/:workflowId/terminate
 * Terminate a workflow
 */
router.post(
  '/:workflowId/terminate',
  authenticate,
  auditLog('terminate_workflow'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workflowId = getRequiredWorkflowId(req.params);
      if (!workflowId) {
        return res.status(400).json({ error: 'Workflow ID is required' });
      }

      const { reason } = req.body;
      
      const temporalClient = await createTemporalClient();
      const handle = temporalClient.workflow.getHandle(workflowId);
      
      await handle.terminate(reason || 'Terminated via API');

      res.json({ message: 'Workflow terminated successfully' });
    } catch (error: unknown) {
      logger.error('Error terminating workflow:', error);
      if ((error as Error).message?.includes('not found')) {
        return res.status(404).json({ error: 'Workflow not found' });
      }
      res.status(500).json({ error: 'Failed to terminate workflow', message: (error as Error).message });
    }
  }
);

/**
 * GET /api/workflows/metrics/summary
 * Get workflow metrics summary
 */
router.get(
  '/metrics/summary',
  authenticate,
  auditLog('get_workflow_metrics'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      // This would typically aggregate metrics from your database
      // For now, return a placeholder structure
      res.json({
        metrics: {
          total: 0,
          running: 0,
          completed: 0,
          failed: 0,
          terminated: 0,
          byType: {},
        },
      });
    } catch (error: unknown) {
      logger.error('Error getting workflow metrics:', error);
      res.status(500).json({ error: 'Failed to get workflow metrics', message: (error as Error).message });
    }
  }
);

export default router;
