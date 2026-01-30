/**
 * Backlog Routes
 * API endpoints for backlog processing
 */

import { Router, Request, Response } from 'express';
import { authenticate, AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../middleware/error-handler.middleware.js';
import { toApiError } from '../../utils/errors.js';
import { createTemporalClient } from '../../temporal/client.js';
import { processBacklogWorkflow } from '../../temporal/workflows/backlog-processor.workflow.js';

const router = Router();

/**
 * POST /api/backlog/process
 * Start processing backlog items
 */
router.post(
  '/process',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { projectId, owner, maxItems, autoAssign } = req.body;

    if (!projectId || !owner) {
      return res.status(400).json({
        error: 'projectId and owner are required',
      });
    }

    // Connect to Temporal
    const client = await createTemporalClient();

    // Start workflow
    const workflowId = `backlog-processor-${Date.now()}`;
    const handle = await client.workflow.start(processBacklogWorkflow, {
      taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'opencode-tasks',
      workflowId,
      args: [{
        projectId,
        owner,
        maxItems: maxItems || 50,
        autoAssign: autoAssign !== false,
      }],
    });

    await client.connection.close();

    res.json({
      success: true,
      workflowId: handle.workflowId,
      runId: handle.firstExecutionRunId,
      message: 'Backlog processing started',
    });
  })
);

/**
 * GET /api/backlog/status/:workflowId
 * Get backlog processing status
 */
router.get(
  '/status/:workflowId',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const workflowId = Array.isArray(req.params.workflowId) ? req.params.workflowId[0] : req.params.workflowId;

    const client = await createTemporalClient();

    try {
      const handle = client.workflow.getHandle(workflowId);
      const result = await handle.result();

      await client.connection.close();

      res.json({
        workflowId,
        status: 'completed',
        result,
      });
    } catch (err: unknown) {
      await client.connection.close();
      throw toApiError(err, 'Workflow not found or not completed', 404, 'WORKFLOW_NOT_FOUND');
    }
  })
);

export default router;
