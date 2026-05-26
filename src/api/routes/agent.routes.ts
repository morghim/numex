/**
 * Agent Routes
 * Handles agent monitoring and management
 */

import { logger } from '../../utils/logger.js';
import { Router, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { agentService } from '../../services/agent.service.js';
import { projectService } from '../../services/project.service.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import type { Agent } from '../../database/repositories/agent.repository.js';

const router = Router();

/** Normalize id from params (array or string); exported for tests */
export function normalizeAgentIdParam(params: { id?: string | string[] } | undefined): string | undefined {
  const raw = params?.id;
  return Array.isArray(raw) ? raw[0] : raw;
}

/**
 * GET /api/agents
 * List all agents with their status
 */
router.get(
  '/',
  authenticate,
  auditLog('list_agents'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath } = req.query;
      
      if (!workspacePath) {
        // If no workspace path, try to get agents from default workspace
        const { config } = await import('../../config/index.js');
        const allAgents: unknown[] = [];
        
        try {
          const project = await projectService.getProjectByWorkspace(config.workspacePath);
          if (project) {
            const agents = await agentService.getAgents(project.project.workspacePath, false);
            allAgents.push(...agents.map((agent: Agent) => ({
              ...agent,
              workspacePath: project.project.workspacePath,
            })));
          }
        } catch (error: unknown) {
          logger.warn(`Failed to get agents from default workspace:`, (error as Error).message);
        }
        
        return res.json({ agents: allAgents });
      }

      const agents = await agentService.getAgents(workspacePath as string, false);
      res.json({ agents: agents.map((agent: Agent) => ({ ...agent, workspacePath })) });
    } catch (error: unknown) {
      logger.error('Error listing agents:', error);
      res.status(500).json({ error: 'Failed to list agents', message: (error as Error).message });
    }
  }
);

/**
 * GET /api/agents/:id
 * Get agent by ID
 */
router.get(
  '/:id',
  authenticate,
  auditLog('get_agent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath } = req.query;
      
      if (!workspacePath) {
        return res.status(400).json({ error: 'workspacePath query parameter is required' });
      }

      const workspacePathStr = Array.isArray(workspacePath) ? workspacePath[0] : workspacePath;
      const agentId = normalizeAgentIdParam(req.params);
      const agent = await agentService.getAgent(workspacePathStr as string, agentId as string);
      if (!agent) {
        return res.status(404).json({ error: 'Agent not found' });
      }
      res.json({ agent: { ...agent, workspacePath: workspacePathStr } });
    } catch (error: unknown) {
      logger.error('Error getting agent:', error);
      res.status(500).json({ error: 'Failed to get agent', message: (error as Error).message });
    }
  }
);

/**
 * POST /api/agents/:id/stop
 * Stop an agent (placeholder - actual implementation would require process management)
 */
router.post(
  '/:id/stop',
  authenticate,
  auditLog('stop_agent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      // Note: Actual agent stopping would require tracking running processes
      // This is a placeholder for the API structure
      res.json({ message: 'Agent stop requested (implementation pending)' });
    } catch (error: unknown) {
      logger.error('Error stopping agent:', error);
      res.status(500).json({ error: 'Failed to stop agent', message: (error as Error).message });
    }
  }
);

/**
 * GET /api/agents/metrics/summary
 * Get agent metrics summary
 */
router.get(
  '/metrics/summary',
  authenticate,
  auditLog('get_agent_metrics'),
  async (req: AuthenticatedRequest, res: Response) => {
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
          agents.forEach((agent: Agent) => {
            if (agent.enabled) {
              running++;
            } else {
              stopped++;
            }
          });
        }
      } catch (error: unknown) {
        errors++;
        logger.warn(`Failed to get agents from default workspace:`, (error as Error).message);
      }

      res.json({
        metrics: {
          total,
          running,
          stopped,
          errors,
        },
      });
    } catch (error: unknown) {
      logger.error('Error getting agent metrics:', error);
      res.status(500).json({ error: 'Failed to get agent metrics', message: (error as Error).message });
    }
  }
);

export default router;
