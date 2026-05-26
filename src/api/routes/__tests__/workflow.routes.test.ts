/**
 * Unit Tests for Workflow Routes
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import workflowRoutes from '../workflow.routes.js';
import { normalizeWorkflowIdParam } from '../workflow.routes.js';
import { createTemporalClient } from '../../../temporal/client.js';

// Mock Temporal client
vi.mock('../../../temporal/client', () => ({
  createTemporalClient: vi.fn(),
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

describe('Workflow Routes', () => {
  let app: express.Application;
  let mockClient: any;
  let mockHandle: any;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/workflows', workflowRoutes);

    mockHandle = {
      describe: vi.fn(),
      fetchHistory: vi.fn(),
      terminate: vi.fn(),
    };

    mockClient = {
      workflow: {
        getHandle: vi.fn().mockReturnValue(mockHandle),
      },
    };

    vi.mocked(createTemporalClient).mockResolvedValue(mockClient as any);
    vi.clearAllMocks();
  });

  describe('GET /api/workflows', () => {
    it('should list workflows', async () => {
      const response = await request(app)
        .get('/api/workflows')
        .expect(200);

      expect(response.body).toHaveProperty('workflows');
      expect(response.body).toHaveProperty('pagination');
    });

    it('should accept limit query param', async () => {
      const response = await request(app)
        .get('/api/workflows')
        .query({ limit: '10' })
        .expect(200);
      expect(response.body.pagination.limit).toBe(10);
    });

    it('should return 500 when listing workflows throws', async () => {
      const failingApp = express();
      failingApp.use(express.json());
      failingApp.use((_req, res, next) => {
        const orig = res.json.bind(res);
        res.json = (body: unknown) => {
          if (typeof body === 'object' && body !== null && (body as any).workflows) {
            throw new Error('list workflows throw');
          }
          return orig(body);
        };
        next();
      });
      failingApp.use('/api/workflows', workflowRoutes);
      const response = await request(failingApp)
        .get('/api/workflows')
        .expect(500);
      expect(response.body).toHaveProperty('error', 'Failed to list workflows');
      expect(response.body).toHaveProperty('message', 'list workflows throw');
    });
  });

  describe('normalizeWorkflowIdParam', () => {
    it('returns first element when workflowId is array', () => {
      expect(normalizeWorkflowIdParam({ workflowId: ['wf-1', 'wf-2'] })).toBe('wf-1');
    });
    it('returns value when workflowId is string', () => {
      expect(normalizeWorkflowIdParam({ workflowId: 'wf-1' })).toBe('wf-1');
    });
    it('returns undefined when params undefined', () => {
      expect(normalizeWorkflowIdParam(undefined)).toBeUndefined();
    });
  });

  describe('GET /api/workflows/:workflowId', () => {
    it('should get workflow by ID', async () => {
      const mockDescription = {
        workflowType: 'test-workflow',
        status: { name: 'RUNNING' },
        runId: 'run-id-123',
        startTime: new Date('2024-01-01'),
        closeTime: null,
      };

      mockHandle.describe.mockResolvedValue(mockDescription);

      const response = await request(app)
        .get('/api/workflows/workflow-123')
        .expect(200);

      expect(response.body).toHaveProperty('workflow');
      expect(response.body.workflow.id).toBe('workflow-123');
      expect(response.body.workflow.workflowType).toBe('test-workflow');
      expect(mockClient.workflow.getHandle).toHaveBeenCalledWith('workflow-123');
    });

    it('should include history when requested', async () => {
      const mockDescription = {
        workflowType: 'test-workflow',
        status: { name: 'COMPLETED' },
        runId: 'run-id-123',
        startTime: new Date('2024-01-01'),
        closeTime: new Date('2024-01-02'),
      };

      const mockHistory = { events: [] };

      mockHandle.describe.mockResolvedValue(mockDescription);
      mockHandle.fetchHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get('/api/workflows/workflow-123')
        .query({ includeHistory: 'true' })
        .expect(200);

      expect(response.body.workflow).toHaveProperty('history');
      expect(mockHandle.fetchHistory).toHaveBeenCalled();
    });

    it('should return 404 for non-existent workflow', async () => {
      mockHandle.describe.mockRejectedValue(new Error('not found'));

      await request(app)
        .get('/api/workflows/non-existent')
        .expect(404);
    });

    it('should return 500 for generic workflow error', async () => {
      mockHandle.describe.mockRejectedValue(new Error('Connection refused'));

      const res = await request(app)
        .get('/api/workflows/wf-1')
        .expect(500);

      expect(res.body).toHaveProperty('error');
      expect(res.body.message).toContain('Connection refused');
    });

    it('should use workflowType.name when workflowType is object', async () => {
      mockHandle.describe.mockResolvedValue({
        workflowType: { name: 'AgentCoordinationWorkflow' },
        status: { name: 'COMPLETED' },
        runId: 'run-1',
        startTime: new Date('2024-01-01'),
        closeTime: new Date('2024-01-02'),
      });

      const response = await request(app)
        .get('/api/workflows/wf-1')
        .expect(200);

      expect(response.body.workflow.workflowType).toBe('AgentCoordinationWorkflow');
    });

    it('should return workflowType "unknown" when workflowType is missing or invalid', async () => {
      mockHandle.describe.mockResolvedValue({
        workflowType: undefined,
        status: { name: 'RUNNING' },
        runId: 'run-1',
        startTime: new Date('2024-01-01'),
        closeTime: null,
      });

      const response = await request(app)
        .get('/api/workflows/wf-1')
        .expect(200);

      expect(response.body.workflow.workflowType).toBe('unknown');
    });
  });

  describe('GET /api/workflows/:workflowId/status', () => {
    it('should get workflow status', async () => {
      const mockDescription = {
        workflowType: 'test-workflow',
        status: { name: 'RUNNING' },
        startTime: new Date('2024-01-01'),
        closeTime: null,
      };

      mockHandle.describe.mockResolvedValue(mockDescription);

      const response = await request(app)
        .get('/api/workflows/workflow-123/status')
        .expect(200);

      expect(response.body).toHaveProperty('status', 'RUNNING');
      expect(response.body).toHaveProperty('workflowType');
    });

    it('should return 404 when workflow not found', async () => {
      mockHandle.describe.mockRejectedValue(new Error('not found'));

      await request(app)
        .get('/api/workflows/missing/status')
        .expect(404);
    });

    it('should return 500 for generic status error', async () => {
      mockHandle.describe.mockRejectedValue(new Error('Temporal unavailable'));

      const res = await request(app)
        .get('/api/workflows/wf-1/status')
        .expect(500);

      expect(res.body).toHaveProperty('error');
      expect(res.body.message).toContain('Temporal unavailable');
    });
  });

  describe('POST /api/workflows/:workflowId/terminate', () => {
    it('should terminate workflow', async () => {
      mockHandle.terminate.mockResolvedValue(undefined);

      const response = await request(app)
        .post('/api/workflows/workflow-123/terminate')
        .send({ reason: 'User requested termination' })
        .expect(200);

      expect(response.body).toHaveProperty('message');
      expect(mockHandle.terminate).toHaveBeenCalledWith('User requested termination');
    });

    it('should use default reason if not provided', async () => {
      mockHandle.terminate.mockResolvedValue(undefined);

      await request(app)
        .post('/api/workflows/workflow-123/terminate')
        .send({})
        .expect(200);

      expect(mockHandle.terminate).toHaveBeenCalledWith('Terminated via API');
    });

    it('should return 404 when workflow not found', async () => {
      mockHandle.terminate.mockRejectedValue(new Error('not found'));

      await request(app)
        .post('/api/workflows/missing/terminate')
        .send({})
        .expect(404);
    });

    it('should return 500 when terminate throws generic error', async () => {
      mockHandle.terminate.mockRejectedValue(new Error('Connection refused'));

      const res = await request(app)
        .post('/api/workflows/wf-1/terminate')
        .send({ reason: 'test' })
        .expect(500);

      expect(res.body).toHaveProperty('error');
      expect(res.body.message).toContain('Connection refused');
    });
  });

  describe('GET /api/workflows/metrics/summary', () => {
    it('should get workflow metrics', async () => {
      const response = await request(app)
        .get('/api/workflows/metrics/summary')
        .expect(200);

      expect(response.body).toHaveProperty('metrics');
      expect(response.body.metrics).toHaveProperty('total');
    });

    it('should return 500 when handler throws', async () => {
      const failingApp = express();
      failingApp.use(express.json());
      failingApp.use((_req, res, next) => {
        const orig = res.json.bind(res);
        res.json = (body: unknown) => {
          if (typeof body === 'object' && body !== null && (body as any).metrics) {
            throw new Error('metrics throw');
          }
          return orig(body);
        };
        next();
      });
      failingApp.use('/api/workflows', workflowRoutes);
      const response = await request(failingApp)
        .get('/api/workflows/metrics/summary')
        .expect(500);
      expect(response.body).toHaveProperty('error', 'Failed to get workflow metrics');
      expect(response.body).toHaveProperty('message', 'metrics throw');
    });
  });
});
