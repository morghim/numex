/**
 * Unit and integration tests for Backlog Routes
 * POST /api/backlog/process starts processBacklogWorkflow with optional agentAutomationEnabled
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import backlogRoutes from '../backlog.routes.js';
import { createTemporalClient } from '../../../temporal/client.js';
import { processBacklogWorkflow } from '../../../temporal/workflows/backlog-processor.workflow.js';

vi.mock('../../../temporal/client.js', () => ({
  createTemporalClient: vi.fn(),
}));

vi.mock('../../../middleware/auth.middleware.js', () => ({
  authenticate: (_req: any, _res: any, next: any) => {
    next();
  },
}));

describe('Backlog Routes', () => {
  let app: express.Application;
  let mockWorkflowStart: ReturnType<typeof vi.fn>;
  let mockConnectionClose: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/backlog', backlogRoutes);

    mockWorkflowStart = vi.fn().mockResolvedValue({
      workflowId: 'backlog-processor-123',
      firstExecutionRunId: 'run-456',
    });
    mockConnectionClose = vi.fn().mockResolvedValue(undefined);

    vi.mocked(createTemporalClient).mockResolvedValue({
      workflow: { start: mockWorkflowStart },
      connection: { close: mockConnectionClose },
    } as any);
    vi.clearAllMocks();
  });

  describe('POST /api/backlog/process', () => {
    it('should return 400 when projectId and owner are missing', async () => {
      await request(app)
        .post('/api/backlog/process')
        .send({})
        .expect(400);

      expect(mockWorkflowStart).not.toHaveBeenCalled();
    });

    it('should start workflow with projectId and owner and default agentAutomationEnabled false', async () => {
      const res = await request(app)
        .post('/api/backlog/process')
        .send({ projectId: 'P1', owner: 'org' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.workflowId).toBe('backlog-processor-123');
      expect(mockWorkflowStart).toHaveBeenCalledTimes(1);
      const callArgs = mockWorkflowStart.mock.calls[0];
      const input = callArgs[1].args[0];
      expect(input).toMatchObject({
        projectId: 'P1',
        owner: 'org',
        maxItems: 50,
        autoAssign: true,
      });
      expect(input.agentAutomationEnabled).toBeFalsy();
    });

    it('should pass agentAutomationEnabled true when body has agentAutomationEnabled true', async () => {
      const orig = process.env.BACKLOG_AGENT_AUTOMATION_ENABLED;
      process.env.BACKLOG_AGENT_AUTOMATION_ENABLED = '';

      await request(app)
        .post('/api/backlog/process')
        .send({ projectId: 'P1', owner: 'org', agentAutomationEnabled: true })
        .expect(200);

      const args = mockWorkflowStart.mock.calls[0][1].args[0];
      expect(args.agentAutomationEnabled).toBe(true);
      process.env.BACKLOG_AGENT_AUTOMATION_ENABLED = orig;
    });

    it('should pass agentAutomationEnabled true when env BACKLOG_AGENT_AUTOMATION_ENABLED is true', async () => {
      const orig = process.env.BACKLOG_AGENT_AUTOMATION_ENABLED;
      process.env.BACKLOG_AGENT_AUTOMATION_ENABLED = 'true';

      await request(app)
        .post('/api/backlog/process')
        .send({ projectId: 'P1', owner: 'org' })
        .expect(200);

      const args = mockWorkflowStart.mock.calls[0][1].args[0];
      expect(args.agentAutomationEnabled).toBe(true);
      process.env.BACKLOG_AGENT_AUTOMATION_ENABLED = orig;
    });
  });

  describe('Integration: POST /api/backlog/process starts a workflow', () => {
    it('starts processBacklogWorkflow and returns workflowId and runId', async () => {
      const res = await request(app)
        .post('/api/backlog/process')
        .send({ projectId: 'PVT_xxx', owner: 'acme', maxItems: 10 })
        .expect(200);

      expect(res.body).toMatchObject({
        success: true,
        message: 'Backlog processing started',
      });
      expect(res.body.workflowId).toBe('backlog-processor-123');
      expect(res.body.runId).toBe('run-456');

      expect(mockWorkflowStart).toHaveBeenCalledTimes(1);
      const [workflowFn, options] = mockWorkflowStart.mock.calls[0];
      expect(workflowFn).toBe(processBacklogWorkflow);
      expect(options).toMatchObject({
        taskQueue: 'opencode-tasks',
        workflowId: expect.stringMatching(/^backlog-processor-\d+$/),
        args: [
          {
            projectId: 'PVT_xxx',
            owner: 'acme',
            maxItems: 10,
            autoAssign: true,
            agentAutomationEnabled: false,
          },
        ],
      });
    });
  });
});
