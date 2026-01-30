/**
 * Agent Routes
 * Handles agent monitoring and management
 */

import { Router, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { asyncHandler } from '../middleware/error-handler.middleware.js';
import { ApiError, toApiError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { agentService } from '../../services/agent.service.js';
import { projectService } from '../../services/project.service.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';

const router = Router();

/**
 * GET /api/agents
 * List all agents with their status
 */
router.get(
  '/',
  authenticate,
  auditLog('list_agents'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath } = req.query;
      
      if (!workspacePath) {
        // If no workspace path, try to get agents from default workspace
        const { config } = await import('../../config/index.js');
        const allAgents: any[] = [];
        
        try {
          const project = await projectService.getProjectByWorkspace(config.workspacePath);
          if (project) {
            const agents = await agentService.getAgents(project.project.workspacePath, false);
            allAgents.push(...agents.map((agent: any) => ({
              ...agent,
              workspacePath: project.project.workspacePath,
            })));
          }
        } catch (err) {
          logger.warn('Failed to get agents from default workspace', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
        
        return res.json({ agents: allAgents });
      }

      const agents = await agentService.getAgents(workspacePath as string, false);
      res.json({ agents: agents.map((agent: any) => ({ ...agent, workspacePath })) });
    } catch (err) {
      throw toApiError(err, 'Failed to list agents', 500, 'LIST_AGENTS_FAILED');
    }
  })
);

/**
 * GET /api/agents/:id
 * Get agent by ID
 */
router.get(
  '/:id',
  authenticate,
  auditLog('get_agent'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath } = req.query;
      
      if (!workspacePath) {
        throw new ApiError('workspacePath query parameter is required', 400, 'MISSING_WORKSPACE_PATH');
      }

      const workspacePathStr = Array.isArray(workspacePath) ? workspacePath[0] : workspacePath;
      const agentId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const agent = await agentService.getAgent(workspacePathStr as string, agentId);
      if (!agent) {
        throw new ApiError('Agent not found', 404, 'AGENT_NOT_FOUND');
      }
      res.json({ agent: { ...agent, workspacePath: workspacePathStr } });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw toApiError(err, 'Failed to get agent', 500, 'GET_AGENT_FAILED');
    }
  })
);

/**
 * POST /api/agents/:id/stop
 * Stop an agent (placeholder - actual implementation would require process management)
 */
router.post(
  '/:id/stop',
  authenticate,
  auditLog('stop_agent'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      // Note: Actual agent stopping would require tracking running processes
      // This is a placeholder for the API structure
      res.json({ message: 'Agent stop requested (implementation pending)' });
    } catch (err) {
      throw toApiError(err, 'Failed to stop agent', 500, 'STOP_AGENT_FAILED');
    }
  })
);

/**
 * GET /api/agents/metrics/summary
 * Get agent metrics summary
 */
router.get(
  '/metrics/summary',
  authenticate,
  auditLog('get_agent_metrics'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { config } = await import('../../config/index.js');
      let total = 0;
      let running = 0;
      let stopped = 0;
      let errors = 0;

      try {
        const project = await projectService.getProjectByWorkspace(config.workspacePath);
        if (project) {
          const agents = await agentService.getAgents(project.project.workspacePath, false);
          total += agents.length;
          // Note: Status tracking would require process monitoring
          // For now, we'll use enabled/disabled as a proxy
          agents.forEach((agent: any) => {
            if (agent.enabled) {
              running++;
            } else {
              stopped++;
            }
          });
        }
      } catch (err) {
        errors++;
        logger.warn('Failed to get agents from default workspace', {
          error: err instanceof Error ? err.message : String(err),
        });
      }

      res.json({
        metrics: {
          total,
          running,
          stopped,
          errors,
        },
      });
    } catch (err) {
      throw toApiError(err, 'Failed to get agent metrics', 500, 'GET_AGENT_METRICS_FAILED');
    }
  })
);

export default router;
