/**
 * Unit Tests for Agent Routes
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import agentRoutes from '../agent.routes.js';
import { normalizeAgentIdParam } from '../agent.routes.js';
import { agentService } from '../../../services/agent.service.js';
import { projectService } from '../../../services/project.service.js';

// Mock services
vi.mock('../../../services/agent.service', () => ({
  agentService: {
    getAgents: vi.fn(),
    getAgent: vi.fn(),
  },
}));

vi.mock('../../../services/project.service', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
    listProjects: vi.fn(),
  },
}));

// Mock authenticate middleware
vi.mock('../../../middleware/auth.middleware', async () => {
  const actual = await vi.importActual('../../../middleware/auth.middleware');
  return {
    ...actual,
    authenticate: (req: any, res: any, next: any) => {
      req.userId = 'test-user-id';
      req.user = { id: 'test-user-id', status: 'active' };
      next();
    },
  };
});

// Mock audit log
vi.mock('../../../middleware/security.middleware', () => ({
  auditLog: (_action: string) => (req: any, res: any, next: any) => next(),
}));

describe('Agent Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/agents', agentRoutes);
    vi.clearAllMocks();
  });

  describe('GET /api/agents', () => {
    it('should list agents for specific workspace', async () => {
      const mockAgents = [
        {
          id: 'agent-1',
          type: 'orchestrator',
          name: 'Test Agent',
          enabled: true,
        },
      ];

      vi.mocked(agentService.getAgents).mockResolvedValue(mockAgents);

      const response = await request(app)
        .get('/api/agents')
        .query({ workspacePath: '/test/workspace' })
        .expect(200);

      expect(response.body).toHaveProperty('agents');
      expect(Array.isArray(response.body.agents)).toBe(true);
      expect(agentService.getAgents).toHaveBeenCalledWith('/test/workspace', false);
    });

    it('should list all agents across all projects', async () => {
      const mockAgents = [
        { id: 'agent-1', enabled: true },
        { id: 'agent-2', enabled: false },
      ];

      // Mock the helper function that gets all projects
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
        project: { id: 'project-1', workspacePath: '/workspace1' },
        agents: [],
      });
      vi.mocked(agentService.getAgents).mockResolvedValue(mockAgents as any);

      const response = await request(app)
        .get('/api/agents')
        .expect(200);

      expect(response.body).toHaveProperty('agents');
      expect(Array.isArray(response.body.agents)).toBe(true);
    });

    it('should return empty agents when no workspacePath and getProjectByWorkspace throws', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockRejectedValue(new Error('No project'));

      const response = await request(app)
        .get('/api/agents')
        .expect(200);

      expect(response.body.agents).toEqual([]);
    });

    it('should return empty agents when no workspacePath and getProjectByWorkspace returns null', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null as any);

      const response = await request(app)
        .get('/api/agents')
        .expect(200);

      expect(response.body.agents).toEqual([]);
    });

    it('should return 500 when workspacePath is set but getAgents throws', async () => {
      vi.mocked(agentService.getAgents).mockRejectedValue(new Error('DB connection failed'));

      const response = await request(app)
        .get('/api/agents')
        .query({ workspacePath: '/test/workspace' })
        .expect(500);

      expect(response.body).toHaveProperty('error', 'Failed to list agents');
      expect(response.body).toHaveProperty('message', 'DB connection failed');
    });
  });

  describe('GET /api/agents/:id', () => {
    it('should get agent by ID', async () => {
      const mockAgent = {
        id: 'agent-1',
        type: 'orchestrator',
        name: 'Test Agent',
      };

      vi.mocked(agentService.getAgent).mockResolvedValue(mockAgent as any);

      const response = await request(app)
        .get('/api/agents/agent-1')
        .query({ workspacePath: '/test/workspace' })
        .expect(200);

      expect(response.body).toHaveProperty('agent');
      expect(response.body.agent.id).toBe('agent-1');
    });

    it('should return 404 for non-existent agent', async () => {
      vi.mocked(agentService.getAgent).mockResolvedValue(null);

      await request(app)
        .get('/api/agents/non-existent')
        .query({ workspacePath: '/test/workspace' })
        .expect(404);
    });

    it('should require workspacePath', async () => {
      await request(app)
        .get('/api/agents/agent-1')
        .expect(400);
    });

    it('should handle array query and params', async () => {
      vi.mocked(agentService.getAgent).mockResolvedValue({ id: 'agent-1', name: 'A' } as any);

      const response = await request(app)
        .get('/api/agents/agent-1')
        .query({ workspacePath: ['/path/one'] })
        .expect(200);

      expect(response.body.agent).toBeDefined();
      expect(agentService.getAgent).toHaveBeenCalledWith('/path/one', 'agent-1');
    });

    it('normalizeAgentIdParam returns first element when id is array', () => {
      expect(normalizeAgentIdParam({ id: ['agent-1', 'agent-2'] })).toBe('agent-1');
    });
    it('normalizeAgentIdParam returns value when id is string', () => {
      expect(normalizeAgentIdParam({ id: 'agent-1' })).toBe('agent-1');
    });

    it('should return 500 when getAgent throws', async () => {
      vi.mocked(agentService.getAgent).mockRejectedValue(new Error('Service unavailable'));

      const response = await request(app)
        .get('/api/agents/agent-1')
        .query({ workspacePath: '/test/workspace' })
        .expect(500);

      expect(response.body).toHaveProperty('error', 'Failed to get agent');
      expect(response.body).toHaveProperty('message', 'Service unavailable');
    });
  });

  describe('POST /api/agents/:id/stop', () => {
    it('should stop an agent', async () => {
      const response = await request(app)
        .post('/api/agents/agent-1/stop')
        .expect(200);

      expect(response.body).toHaveProperty('message');
    });

    it('should return 500 when handler throws', async () => {
      const appWithFailingJson = express();
      appWithFailingJson.use(express.json());
      appWithFailingJson.use((_req, res, next) => {
        const orig = res.json.bind(res);
        res.json = (body: unknown) => {
          const isSuccess = typeof body === 'object' && body !== null && (body as any).message === 'Agent stop requested (implementation pending)';
          if (isSuccess) throw new Error('res.json throw');
          return orig(body);
        };
        next();
      });
      appWithFailingJson.use('/api/agents', agentRoutes);
      const response = await request(appWithFailingJson)
        .post('/api/agents/agent-1/stop')
        .expect(500);
      expect(response.body).toHaveProperty('error', 'Failed to stop agent');
      expect(response.body).toHaveProperty('message', 'res.json throw');
    });
  });

  describe('GET /api/agents/metrics/summary', () => {
    it('should get agent metrics', async () => {
      const mockAgents = [
        { id: 'agent-1', enabled: true },
        { id: 'agent-2', enabled: false },
      ];

      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
        project: { id: 'project-1', workspacePath: '/workspace1' },
        agents: [],
      });
      vi.mocked(agentService.getAgents).mockResolvedValue(mockAgents as any);

      const response = await request(app)
        .get('/api/agents/metrics/summary')
        .expect(200);

      expect(response.body).toHaveProperty('metrics');
      expect(response.body.metrics.total).toBe(2);
      expect(response.body.metrics.running).toBe(1);
      expect(response.body.metrics.stopped).toBe(1);
    });

    it('should return zeros when getProjectByWorkspace throws', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockRejectedValue(new Error('DB error'));

      const response = await request(app)
        .get('/api/agents/metrics/summary')
        .expect(200);

      expect(response.body.metrics).toEqual({
        total: 0,
        running: 0,
        stopped: 0,
        errors: 1,
      });
    });

    it('should return 500 when outer handler throws', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
        project: { workspacePath: '/w' },
        agents: [],
      });
      vi.mocked(agentService.getAgents).mockResolvedValue([{ enabled: true }] as any);
      const appThrowOnMetricsJson = express();
      appThrowOnMetricsJson.use(express.json());
      appThrowOnMetricsJson.use((_req, res, next) => {
        const orig = res.json.bind(res);
        res.json = (body: unknown) => {
          if (typeof body === 'object' && body !== null && 'metrics' in body) throw new Error('getAgents throw');
          return orig(body);
        };
        next();
      });
      appThrowOnMetricsJson.use('/api/agents', agentRoutes);
      const response = await request(appThrowOnMetricsJson)
        .get('/api/agents/metrics/summary')
        .expect(500);
      expect(response.body).toHaveProperty('error', 'Failed to get agent metrics');
      expect(response.body).toHaveProperty('message', 'getAgents throw');
    });
  });
});
