/**
 * Backlog Routes Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import backlogRoutes from '../backlog.routes.js';
import { createTemporalClient } from '../../../temporal/client.js';

// Mock dependencies
vi.mock('../../../temporal/client.js');
vi.mock('../../../temporal/workflows/backlog-processor.workflow.js', () => ({
  processBacklogWorkflow: vi.fn(),
}));

// Mock auth middleware
vi.mock('../../../middleware/auth.middleware', () => ({
  authenticate: (req: any, res: any, next: any) => {
    req.userId = 'test-user-id';
    req.user = { id: 'test-user-id', status: 'active' };
    next();
  },
}));

describe('Backlog Routes', () => {
  let app: express.Application;
  let mockTemporalClient: any;
  let mockWorkflowHandle: any;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/backlog', backlogRoutes);

    mockWorkflowHandle = {
      workflowId: 'test-workflow-id',
      firstExecutionRunId: 'test-run-id',
    };

    mockTemporalClient = {
      workflow: {
        start: vi.fn().mockResolvedValue(mockWorkflowHandle),
        getHandle: vi.fn().mockReturnValue({
          result: vi.fn().mockResolvedValue({ processed: 5 }),
        }),
      },
      connection: {
        close: vi.fn().mockResolvedValue(undefined),
      },
    };

    vi.mocked(createTemporalClient).mockResolvedValue(mockTemporalClient);
    vi.clearAllMocks();
  });

  describe('POST /api/backlog/process', () => {
    it('should start backlog processing workflow with valid data', async () => {
      const response = await request(app)
        .post('/api/backlog/process')
        .send({
          projectId: 'project-123',
          owner: 'owner-123',
          maxItems: 50,
          autoAssign: true,
        });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        success: true,
        workflowId: 'test-workflow-id',
        runId: 'test-run-id',
        message: 'Backlog processing started',
      });
      expect(createTemporalClient).toHaveBeenCalled();
      expect(mockTemporalClient.workflow.start).toHaveBeenCalled();
    });

    it('should use default values for maxItems and autoAssign', async () => {
      const response = await request(app)
        .post('/api/backlog/process')
        .send({
          projectId: 'project-123',
          owner: 'owner-123',
        });

      expect(response.status).toBe(200);
      const callArgs = mockTemporalClient.workflow.start.mock.calls[0][1];
      expect(callArgs.args[0]).toMatchObject({
        maxItems: 50,
        autoAssign: true,
      });
    });

    it('should return 400 if projectId is missing', async () => {
      const response = await request(app)
        .post('/api/backlog/process')
        .send({
          owner: 'owner-123',
        });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: 'projectId and owner are required',
      });
      expect(mockTemporalClient.workflow.start).not.toHaveBeenCalled();
    });

    it('should return 400 if owner is missing', async () => {
      const response = await request(app)
        .post('/api/backlog/process')
        .send({
          projectId: 'project-123',
        });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: 'projectId and owner are required',
      });
    });

    it('should handle Temporal client errors', async () => {
      vi.mocked(createTemporalClient).mockRejectedValue(new Error('Connection failed'));

      const response = await request(app)
        .post('/api/backlog/process')
        .send({
          projectId: 'project-123',
          owner: 'owner-123',
        });

      expect(response.status).toBe(500);
    });
  });

  describe('GET /api/backlog/status/:workflowId', () => {
    it('should return workflow status when completed', async () => {
      const response = await request(app)
        .get('/api/backlog/status/test-workflow-id');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        workflowId: 'test-workflow-id',
        status: 'completed',
        result: { processed: 5 },
      });
      expect(mockTemporalClient.workflow.getHandle).toHaveBeenCalledWith('test-workflow-id');
    });

    it('should return 404 when workflow not found', async () => {
      mockTemporalClient.workflow.getHandle.mockReturnValue({
        result: vi.fn().mockRejectedValue(new Error('Workflow not found')),
      });

      const response = await request(app)
        .get('/api/backlog/status/non-existent');

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({
        error: 'Workflow not found or not completed',
      });
    });

    it('should close Temporal connection after processing', async () => {
      await request(app)
        .get('/api/backlog/status/test-workflow-id');

      expect(mockTemporalClient.connection.close).toHaveBeenCalled();
    });
  });
});
