/**
 * Backlog Routes
 * API endpoints for backlog processing.
 *
 * Agent-driven automation (issue #76):
 * - When agentAutomationEnabled is true (body or env BACKLOG_AGENT_AUTOMATION_ENABLED),
 *   the backlog workflow for each item: prepares a task (project/task resolution),
 *   then starts the existing agent coordination workflow (same path as task scheduler).
 * - Triggers: POST /api/backlog/process (body: projectId, owner; optional agentAutomationEnabled),
 *   CLI `backlog-processor start` or `backlog-processor run` (env BACKLOG_AGENT_AUTOMATION_ENABLED or --agent-automation),
 *   scripts: scripts/start-backlog-processor.ts, scripts/auto-backlog-processor.ts (env BACKLOG_AGENT_AUTOMATION_ENABLED).
 */

import { Router, Request, Response } from 'express';
import { authenticate, AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../middleware/error-handler.middleware.js';
import { createTemporalClient } from '../../temporal/client.js';
import { processBacklogWorkflow } from '../../temporal/workflows/backlog-processor.workflow.js';

const router = Router();

/**
 * POST /api/backlog/process
 * Start processing backlog items. Starts processBacklogWorkflow (same workflow as CLI
 * backlog-processor start/run). Body: projectId, owner (required); maxItems?, autoAssign?,
 * agentAutomationEnabled? (optional). Agent automation can also be enabled via env
 * BACKLOG_AGENT_AUTOMATION_ENABLED=true.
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

    // Feature flag: agent-driven automation (prepare task + start agent coordination workflow per item).
    // Default is false for safe rollout; set via body or BACKLOG_AGENT_AUTOMATION_ENABLED to enable.
    const agentAutomationEnabled = req.body.agentAutomationEnabled === true
      || process.env.BACKLOG_AGENT_AUTOMATION_ENABLED === 'true';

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
        agentAutomationEnabled,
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
    } catch (error: any) {
      await client.connection.close();
      
      res.status(404).json({
        error: 'Workflow not found or not completed',
        message: error.message,
      });
    }
  })
);

export default router;
