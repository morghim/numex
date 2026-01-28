/**
 * Analytics Routes
 * Provides analytics and reporting endpoints for agent performance
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { metricsService } from '../../services/metrics.service.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { config } from '../../config/index.js';

const router = Router();

/**
 * GET /api/analytics/dashboard
 * Get comprehensive dashboard metrics
 */
router.get(
  '/dashboard',
  authenticate,
  auditLog('get_analytics_dashboard'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath } = req.query;
      const workspace = (workspacePath as string) || config.workspacePath;

      const dashboard = await metricsService.getDashboardMetrics(workspace);
      res.json({ dashboard });
    } catch (error: any) {
      console.error('Error getting analytics dashboard:', error);
      res.status(500).json({ error: 'Failed to get analytics dashboard', message: error.message });
    }
  }
);

/**
 * GET /api/analytics/agents
 * Get all agents performance metrics
 */
router.get(
  '/agents',
  authenticate,
  auditLog('get_analytics_agents'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath, startDate, endDate } = req.query;
      const workspace = (workspacePath as string) || config.workspacePath;

      let timeRange: { start: Date; end: Date } | undefined;
      if (startDate && endDate) {
        timeRange = {
          start: new Date(startDate as string),
          end: new Date(endDate as string),
        };
      }

      const agents = await metricsService.getAllAgentsMetrics(workspace, timeRange);
      res.json({ agents });
    } catch (error: any) {
      console.error('Error getting agent analytics:', error);
      res.status(500).json({ error: 'Failed to get agent analytics', message: error.message });
    }
  }
);

/**
 * GET /api/analytics/agents/:agentId
 * Get specific agent performance metrics
 */
router.get(
  '/agents/:agentId',
  authenticate,
  auditLog('get_analytics_agent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath, startDate, endDate } = req.query;
      const workspace = (workspacePath as string) || config.workspacePath;
      const agentId = req.params.agentId;

      let timeRange: { start: Date; end: Date } | undefined;
      if (startDate && endDate) {
        timeRange = {
          start: new Date(startDate as string),
          end: new Date(endDate as string),
        };
      }

      const metrics = await metricsService.getAgentMetrics(workspace, agentId, timeRange);
      if (!metrics) {
        return res.status(404).json({ error: 'Agent metrics not found' });
      }

      res.json({ metrics });
    } catch (error: any) {
      console.error('Error getting agent metrics:', error);
      res.status(500).json({ error: 'Failed to get agent metrics', message: error.message });
    }
  }
);

/**
 * GET /api/analytics/tasks/trends
 * Get task completion trends over time
 */
router.get(
  '/tasks/trends',
  authenticate,
  auditLog('get_analytics_task_trends'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath, startDate, endDate, groupBy } = req.query;
      const workspace = (workspacePath as string) || config.workspacePath;

      let timeRange: { start: Date; end: Date } | undefined;
      if (startDate && endDate) {
        timeRange = {
          start: new Date(startDate as string),
          end: new Date(endDate as string),
        };
      }

      const trends = await metricsService.getTaskCompletionTrends(
        workspace,
        timeRange,
        (groupBy as 'day' | 'week' | 'month') || 'day'
      );
      res.json({ trends });
    } catch (error: any) {
      console.error('Error getting task trends:', error);
      res.status(500).json({ error: 'Failed to get task trends', message: error.message });
    }
  }
);

/**
 * GET /api/analytics/tasks/:taskId
 * Get specific task metrics
 */
router.get(
  '/tasks/:taskId',
  authenticate,
  auditLog('get_analytics_task'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath } = req.query;
      const workspace = (workspacePath as string) || config.workspacePath;
      const taskId = req.params.taskId;

      const metrics = await metricsService.getTaskMetrics(workspace, taskId);
      if (!metrics) {
        return res.status(404).json({ error: 'Task metrics not found' });
      }

      res.json({ metrics });
    } catch (error: any) {
      console.error('Error getting task metrics:', error);
      res.status(500).json({ error: 'Failed to get task metrics', message: error.message });
    }
  }
);

/**
 * GET /api/analytics/costs
 * Get cost metrics
 */
router.get(
  '/costs',
  authenticate,
  auditLog('get_analytics_costs'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath, startDate, endDate, agentId, projectId } = req.query;
      const workspace = (workspacePath as string) || config.workspacePath;

      let timeRange: { start: Date; end: Date } | undefined;
      if (startDate && endDate) {
        timeRange = {
          start: new Date(startDate as string),
          end: new Date(endDate as string),
        };
      }

      const costs = await metricsService.getCostMetrics(
        workspace,
        timeRange,
        agentId as string | undefined,
        projectId as string | undefined
      );
      res.json({ costs });
    } catch (error: any) {
      console.error('Error getting cost metrics:', error);
      res.status(500).json({ error: 'Failed to get cost metrics', message: error.message });
    }
  }
);

/**
 * GET /api/analytics/costs/trends
 * Get cost trends over time
 */
router.get(
  '/costs/trends',
  authenticate,
  auditLog('get_analytics_cost_trends'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath, startDate, endDate, groupBy } = req.query;
      const workspace = (workspacePath as string) || config.workspacePath;

      let timeRange: { start: Date; end: Date } | undefined;
      if (startDate && endDate) {
        timeRange = {
          start: new Date(startDate as string),
          end: new Date(endDate as string),
        };
      }

      const trends = await metricsService.getCostTrends(
        workspace,
        timeRange,
        (groupBy as 'day' | 'week' | 'month') || 'day'
      );
      res.json({ trends });
    } catch (error: any) {
      console.error('Error getting cost trends:', error);
      res.status(500).json({ error: 'Failed to get cost trends', message: error.message });
    }
  }
);

/**
 * GET /api/analytics/efficiency
 * Get efficiency metrics
 */
router.get(
  '/efficiency',
  authenticate,
  auditLog('get_analytics_efficiency'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath, startDate, endDate } = req.query;
      const workspace = (workspacePath as string) || config.workspacePath;

      let timeRange: { start: Date; end: Date } | undefined;
      if (startDate && endDate) {
        timeRange = {
          start: new Date(startDate as string),
          end: new Date(endDate as string),
        };
      }

      const efficiency = await metricsService.getEfficiencyMetrics(workspace, timeRange);
      res.json({ efficiency });
    } catch (error: any) {
      console.error('Error getting efficiency metrics:', error);
      res.status(500).json({ error: 'Failed to get efficiency metrics', message: error.message });
    }
  }
);

/**
 * GET /api/analytics/report
 * Get comprehensive analytics report
 */
router.get(
  '/report',
  authenticate,
  auditLog('get_analytics_report'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath, startDate, endDate } = req.query;
      const workspace = (workspacePath as string) || config.workspacePath;

      let timeRange: { start: Date; end: Date } | undefined;
      if (startDate && endDate) {
        timeRange = {
          start: new Date(startDate as string),
          end: new Date(endDate as string),
        };
      }

      // Get all analytics data
      const [dashboard, agents, taskTrends, costTrends, efficiency] = await Promise.all([
        metricsService.getDashboardMetrics(workspace),
        metricsService.getAllAgentsMetrics(workspace, timeRange),
        metricsService.getTaskCompletionTrends(workspace, timeRange, 'day'),
        metricsService.getCostTrends(workspace, timeRange, 'day'),
        metricsService.getEfficiencyMetrics(workspace, timeRange),
      ]);

      res.json({
        report: {
          dashboard,
          agents,
          taskTrends,
          costTrends,
          efficiency,
          generatedAt: new Date().toISOString(),
          timeRange: timeRange || null,
        },
      });
    } catch (error: any) {
      console.error('Error generating analytics report:', error);
      res.status(500).json({ error: 'Failed to generate analytics report', message: error.message });
    }
  }
);

export default router;
