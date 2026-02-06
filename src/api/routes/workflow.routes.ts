/**
 * Workflow Routes
 * Handles Temporal workflow monitoring and management
 */

import { logger } from '../../utils/logger.js';
import { Router, Request, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { createTemporalClient } from '../../temporal/client.js';
import { getTemporalConfig } from '../../config/temporal.config.js';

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
      const { status, workflowType, limit = 50 } = req.query;
      
      const temporalClient = await createTemporalClient();
      const temporalCfg = getTemporalConfig();

      // List workflows from Temporal
      const workflows: any[] = [];
      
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
    } catch (error: any) {
      logger.error('Error listing workflows:', error);
      res.status(500).json({ error: 'Failed to list workflows', message: error.message });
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
      const workflowIdParam = Array.isArray(req.params.workflowId) 
        ? req.params.workflowId[0] 
        : req.params.workflowId;
      const workflowId = workflowIdParam;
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
          workflowType: (description as any).workflowType?.name || (description as any).workflowType || 'unknown',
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
    } catch (error: any) {
      logger.error('Error getting workflow:', error);
      if (error.message?.includes('not found')) {
        return res.status(404).json({ error: 'Workflow not found' });
      }
      res.status(500).json({ error: 'Failed to get workflow', message: error.message });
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
      const workflowIdParam = Array.isArray(req.params.workflowId) 
        ? req.params.workflowId[0] 
        : req.params.workflowId;
      const workflowId = workflowIdParam;
      const temporalClient = await createTemporalClient();

      const handle = temporalClient.workflow.getHandle(workflowId);
      const description = await handle.describe();

      res.json({
        status: description.status.name,
        workflowType: (description as any).workflowType?.name || (description as any).workflowType || 'unknown',
        startTime: description.startTime,
        closeTime: description.closeTime,
      });
    } catch (error: any) {
      logger.error('Error getting workflow status:', error);
      if (error.message?.includes('not found')) {
        return res.status(404).json({ error: 'Workflow not found' });
      }
      res.status(500).json({ error: 'Failed to get workflow status', message: error.message });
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
      const workflowIdParam = Array.isArray(req.params.workflowId) 
        ? req.params.workflowId[0] 
        : req.params.workflowId;
      const { reason } = req.body;
      
      const temporalClient = await createTemporalClient();
      const handle = temporalClient.workflow.getHandle(workflowIdParam);
      
      await handle.terminate(reason || 'Terminated via API');

      res.json({ message: 'Workflow terminated successfully' });
    } catch (error: any) {
      logger.error('Error terminating workflow:', error);
      if (error.message?.includes('not found')) {
        return res.status(404).json({ error: 'Workflow not found' });
      }
      res.status(500).json({ error: 'Failed to terminate workflow', message: error.message });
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
    } catch (error: any) {
      logger.error('Error getting workflow metrics:', error);
      res.status(500).json({ error: 'Failed to get workflow metrics', message: error.message });
    }
  }
);

export default router;
