/**
 * Unit tests for Backlog API routes
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import backlogRoutes from '../backlog.routes.js';

const mockWorkflowStart = vi.fn();
const mockGetHandle = vi.fn();
const mockConnectionClose = vi.fn();

vi.mock('../../../temporal/client.js', () => ({
  createTemporalClient: vi.fn().mockResolvedValue({
    workflow: {
      start: (...args: unknown[]) => mockWorkflowStart(...args),
      getHandle: (id: string) => mockGetHandle(id),
    },
    connection: { close: () => mockConnectionClose() },
  }),
}));

vi.mock('../../../middleware/auth.middleware.js', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.userId = 'test-user';
    req.user = { id: 'test-user', status: 'active' };
    next();
  },
}));

describe('Backlog Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/backlog', backlogRoutes);
    vi.clearAllMocks();
    mockWorkflowStart.mockResolvedValue({
      workflowId: 'backlog-processor-123',
      firstExecutionRunId: 'run-1',
    });
    mockConnectionClose.mockResolvedValue(undefined);
  });

  describe('POST /api/backlog/process', () => {
    it('returns 400 when projectId or owner missing', async () => {
      await request(app)
        .post('/api/backlog/process')
        .send({})
        .expect(400);

      await request(app)
        .post('/api/backlog/process')
        .send({ projectId: 'p1' })
        .expect(400);

      await request(app)
        .post('/api/backlog/process')
        .send({ owner: 'owner' })
        .expect(400);

      expect(mockWorkflowStart).not.toHaveBeenCalled();
    });

    it('starts workflow and returns workflowId when projectId and owner provided', async () => {
      const res = await request(app)
        .post('/api/backlog/process')
        .send({ projectId: 'proj-1', owner: 'acme' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.workflowId).toBe('backlog-processor-123');
      expect(res.body.message).toContain('Backlog processing started');
      expect(mockWorkflowStart).toHaveBeenCalled();
      expect(mockConnectionClose).toHaveBeenCalled();
    });

    it('passes maxItems and autoAssign to workflow args', async () => {
      await request(app)
        .post('/api/backlog/process')
        .send({
          projectId: 'p1',
          owner: 'o1',
          maxItems: 10,
          autoAssign: false,
        })
        .expect(200);

      expect(mockWorkflowStart).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          args: [
            expect.objectContaining({
              projectId: 'p1',
              owner: 'o1',
              maxItems: 10,
              autoAssign: false,
            }),
          ],
        })
      );
    });
  });

  describe('GET /api/backlog/status/:workflowId', () => {
    it('returns workflow result when handle.result() resolves', async () => {
      mockGetHandle.mockReturnValue({
        result: vi.fn().mockResolvedValue({ processed: 5 }),
      });

      const res = await request(app)
        .get('/api/backlog/status/wf-123')
        .expect(200);

      expect(res.body.workflowId).toBe('wf-123');
      expect(res.body.status).toBe('completed');
      expect(res.body.result).toEqual({ processed: 5 });
    });

    it('returns 404 when handle.result() rejects (workflow not found or not completed)', async () => {
      mockGetHandle.mockReturnValue({
        result: vi.fn().mockRejectedValue(new Error('Workflow failed')),
      });

      const res = await request(app)
        .get('/api/backlog/status/wf-bad')
        .expect(404);

      expect(res.body.error).toContain('Workflow not found or not completed');
      expect(res.body.message).toContain('Workflow failed');
    });

    it('calls getHandle with workflowId from params', async () => {
      mockGetHandle.mockReturnValue({
        result: vi.fn().mockResolvedValue({ done: true }),
      });
      await request(app).get('/api/backlog/status/my-workflow-id').expect(200);
      expect(mockGetHandle).toHaveBeenCalledWith('my-workflow-id');
    });
  });
});
