/**
 * Unit Tests for Workspace Webhook Routes
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import workspaceWebhookRoutes from '../workspace-webhook.routes.js';
import crypto from 'crypto';
import {
  startAgentWorkflowForIssue,
  handleIssueComment,
  handlePullRequest,
  handlePRReview,
  handleMentionCommandFromIssueComment,
} from '../../../webhook-server.js';
import { projectService } from '../../../services/project.service.js';
import { githubService } from '../../../services/github.js';

// Mock dependencies
vi.mock('../../../webhook-server.js', () => ({
  startAgentWorkflowForIssue: vi.fn(),
  handleIssueComment: vi.fn(),
  handlePullRequest: vi.fn(),
  handlePRReview: vi.fn(),
  handleMentionCommandFromIssueComment: vi.fn(),
}));

vi.mock('../../../services/project.service.js', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
  },
}));

vi.mock('../../../services/github.js', () => ({
  githubService: {
    postComment: vi.fn(),
    postErrorComment: vi.fn(),
  },
}));

vi.mock('../../../middleware/security.middleware.js', () => ({
  webhookRateLimit: (req: any, res: any, next: any) => next(),
}));

vi.mock('../../../config/index.js', () => ({
  config: {
    workspacesDir: '/workspaces',
    githubWebhookSecret: 'test-secret',
  },
}));

describe('Workspace Webhook Routes', () => {
  let app: express.Application;
  const secret = 'test-secret';
  const workspaceName = 'test-workspace';
  const workspacePath = '/workspaces/test-workspace';

  // Helper to generate valid signature
  const generateSignature = (payload: string | Buffer): string => {
    const payloadBuffer = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
    const sig = crypto.createHmac('sha256', secret).update(payloadBuffer).digest('hex');
    return `sha256=${sig}`;
  };

  beforeEach(() => {
    app = express();
    app.use(express.raw({ type: 'application/json' }));
    app.use('/api/:workspace_name/github', workspaceWebhookRoutes);

    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
      project: {
        id: 'project-123',
        name: 'Test Project',
        workspacePath,
        githubRepo: 'owner/repo',
      },
    } as any);

    vi.clearAllMocks();
  });

  describe('POST /api/:workspace_name/github/event', () => {
    describe('Workspace validation', () => {
      it('should return 400 if workspace_name is missing', async () => {
        const payload = JSON.stringify({ test: 'data' });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post('/api//github/event')
          .set('X-GitHub-Event', 'ping')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(400);
        expect(response.body).toHaveProperty('error', 'Missing workspace name');
      });

      it('should return 404 if workspace not found', async () => {
        vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);

        const payload = JSON.stringify({ test: 'data' });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'ping')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(404);
        expect(response.body).toHaveProperty('error', 'Workspace not found');
      });

      it('should sanitize workspace name', async () => {
        const payload = JSON.stringify({ zen: 'test' });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post('/api/test..workspace/github/event')
          .set('X-GitHub-Event', 'ping')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        // Should either work with sanitized name or fail validation
        expect([200, 400, 404]).toContain(response.status);
      });
    });

    describe('Signature verification', () => {
      it('should reject request with invalid signature', async () => {
        const payload = JSON.stringify({ test: 'data' });
        const invalidSignature = 'sha256=invalid';

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'ping')
          .set('X-Hub-Signature-256', invalidSignature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(401);
        expect(response.body).toHaveProperty('error', 'Invalid webhook signature');
      });

      it('should accept request with valid signature', async () => {
        const payload = JSON.stringify({ zen: 'test' });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'ping')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(200);
      });
    });

    describe('Ping event', () => {
      it('should handle ping event', async () => {
        const payload = JSON.stringify({ zen: 'test' });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'ping')
          .set('X-Hub-Signature-256', signature)
          .set('X-GitHub-Delivery', 'delivery-id')
          .set('X-GitHub-Hook-ID', 'hook-id')
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty('status', 'ok');
        expect(response.body).toHaveProperty('message', 'pong');
        expect(response.body).toHaveProperty('workspace', workspaceName);
      });
    });

    describe('Issue events', () => {
      it('should handle issue opened event', async () => {
        const payload = JSON.stringify({
          action: 'opened',
          issue: {
            number: 123,
            title: 'Test Issue',
          },
          repository: {
            full_name: 'owner/repo',
          },
        });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'issues')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty('status', 'ok');
      });

      it('should handle issue labeled with trigger label', async () => {
        const payload = JSON.stringify({
          action: 'labeled',
          issue: {
            number: 123,
            title: 'Test Issue',
          },
          repository: {
            full_name: 'owner/repo',
          },
          label: {
            name: 'ready',
          },
        });
        const signature = generateSignature(payload);

        vi.mocked(startAgentWorkflowForIssue).mockResolvedValue('workflow-id-123');
        vi.mocked(githubService.postComment).mockResolvedValue(undefined);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'issues')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(202);
        expect(response.body).toHaveProperty('status', 'accepted');
      });

      it('should ignore non-trigger labels', async () => {
        const payload = JSON.stringify({
          action: 'labeled',
          issue: {
            number: 123,
          },
          repository: {
            full_name: 'owner/repo',
          },
          label: {
            name: 'bug',
          },
        });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'issues')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty('status', 'ignored');
        expect(startAgentWorkflowForIssue).not.toHaveBeenCalled();
      });

      it('should handle missing issue data', async () => {
        const payload = JSON.stringify({
          action: 'opened',
          repository: {
            full_name: 'owner/repo',
          },
        });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'issues')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty('status', 'ignored');
      });
    });

    describe('Issue comment events', () => {
      it('should handle issue comment created', async () => {
        const payload = JSON.stringify({
          action: 'created',
          issue: {
            number: 123,
          },
          comment: {
            body: 'Test comment',
          },
          repository: {
            full_name: 'owner/repo',
          },
        });
        const signature = generateSignature(payload);

        vi.mocked(handleIssueComment).mockResolvedValue(undefined);
        vi.mocked(handleMentionCommandFromIssueComment).mockResolvedValue(undefined);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'issue_comment')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(202);
        expect(response.body).toHaveProperty('status', 'accepted');
      });

      it('should return 400 if missing required data', async () => {
        const payload = JSON.stringify({
          action: 'created',
          repository: {
            full_name: 'owner/repo',
          },
        });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'issue_comment')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(400);
        expect(response.body).toHaveProperty('error', 'Missing required data');
      });
    });

    describe('Pull request events', () => {
      it('should handle pull request opened', async () => {
        const payload = JSON.stringify({
          action: 'opened',
          pull_request: {
            number: 456,
            title: 'Test PR',
          },
          repository: {
            full_name: 'owner/repo',
          },
        });
        const signature = generateSignature(payload);

        vi.mocked(handlePullRequest).mockResolvedValue(undefined);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'pull_request')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(202);
        expect(response.body).toHaveProperty('status', 'accepted');
      });

      it('should return 400 if missing PR data', async () => {
        const payload = JSON.stringify({
          action: 'opened',
          repository: {
            full_name: 'owner/repo',
          },
        });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'pull_request')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(400);
        expect(response.body).toHaveProperty('error', 'Missing required data');
      });
    });

    describe('PR review events', () => {
      it('should handle PR review submitted', async () => {
        const payload = JSON.stringify({
          action: 'submitted',
          pull_request: {
            number: 456,
          },
          repository: {
            full_name: 'owner/repo',
          },
          review: {
            body: 'Looks good!',
            state: 'approved',
          },
        });
        const signature = generateSignature(payload);

        vi.mocked(handlePRReview).mockResolvedValue(undefined);
        vi.mocked(handleMentionCommandFromIssueComment).mockResolvedValue(undefined);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'pull_request_review')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(202);
        expect(response.body).toHaveProperty('status', 'accepted');
      });
    });

    describe('Unknown events', () => {
      it('should ignore unknown event types', async () => {
        const payload = JSON.stringify({ test: 'data' });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-GitHub-Event', 'unknown_event')
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty('status', 'ignored');
      });

      it('should return 400 if event header is missing', async () => {
        const payload = JSON.stringify({ test: 'data' });
        const signature = generateSignature(payload);

        const response = await request(app)
          .post(`/api/${workspaceName}/github/event`)
          .set('X-Hub-Signature-256', signature)
          .set('Content-Type', 'application/json')
          .send(payload);

        expect(response.status).toBe(400);
        expect(response.body).toHaveProperty('error', 'Missing event type');
      });
    });
  });
});
