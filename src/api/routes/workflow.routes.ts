/**
 * Workflow Routes
 * Handles Temporal workflow monitoring and management
 */

import { Router, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../middleware/error-handler.middleware.js';
import { ApiError, toApiError } from '../../utils/errors.js';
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
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, workflowType, limit = 50 } = req.query;
      
      await createTemporalClient();
      getTemporalConfig();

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
    } catch (err) {
      throw toApiError(err, 'Failed to list workflows', 500, 'LIST_WORKFLOWS_FAILED');
    }
  })
);

/**
 * GET /api/workflows/:workflowId
 * Get workflow by ID
 */
router.get(
  '/:workflowId',
  authenticate,
  auditLog('get_workflow'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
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
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('not found')) {
        throw new ApiError('Workflow not found', 404, 'WORKFLOW_NOT_FOUND');
      }
      throw toApiError(err, 'Failed to get workflow', 500, 'GET_WORKFLOW_FAILED');
    }
  })
);

/**
 * GET /api/workflows/:workflowId/status
 * Get workflow status
 */
router.get(
  '/:workflowId/status',
  authenticate,
  auditLog('get_workflow_status'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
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
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('not found')) {
        throw new ApiError('Workflow not found', 404, 'WORKFLOW_NOT_FOUND');
      }
      throw toApiError(err, 'Failed to get workflow status', 500, 'GET_WORKFLOW_STATUS_FAILED');
    }
  })
);

/**
 * POST /api/workflows/:workflowId/terminate
 * Terminate a workflow
 */
router.post(
  '/:workflowId/terminate',
  authenticate,
  auditLog('terminate_workflow'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workflowIdParam = Array.isArray(req.params.workflowId) 
        ? req.params.workflowId[0] 
        : req.params.workflowId;
      const { reason } = req.body;
      
      const temporalClient = await createTemporalClient();
      const handle = temporalClient.workflow.getHandle(workflowIdParam);
      
      await handle.terminate(reason || 'Terminated via API');

      res.json({ message: 'Workflow terminated successfully' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('not found')) {
        throw new ApiError('Workflow not found', 404, 'WORKFLOW_NOT_FOUND');
      }
      throw toApiError(err, 'Failed to terminate workflow', 500, 'TERMINATE_WORKFLOW_FAILED');
    }
  })
);

/**
 * GET /api/workflows/metrics/summary
 * Get workflow metrics summary
 */
router.get(
  '/metrics/summary',
  authenticate,
  auditLog('get_workflow_metrics'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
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
    } catch (err) {
      throw toApiError(err, 'Failed to get workflow metrics', 500, 'GET_WORKFLOW_METRICS_FAILED');
    }
  })
);

export default router;
