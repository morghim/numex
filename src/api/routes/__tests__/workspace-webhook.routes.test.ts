/**
 * Minimal tests for workspace-webhook routes: validateWorkspace, signature, routing
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import workspaceWebhookRoutes from '../workspace-webhook.routes.js';
import { projectService } from '../../../services/project.service.js';
import { verifyGitHubWebhook } from '../../../utils/webhook-verification.js';

vi.mock('../../../services/project.service.js', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
  },
}));

vi.mock('../../../config/index.js', () => ({
  config: { workspacesDir: '/workspaces', githubWebhookSecret: 'test-secret' },
}));

vi.mock('../../../utils/logger.js', () => ({
  logger: { http: vi.fn(), warn: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

vi.mock('../../../utils/webhook-verification.js', () => ({
  verifyGitHubWebhook: vi.fn(),
}));

vi.mock('../../../middleware/security.middleware.js', () => ({
  webhookRateLimit: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock('../../../webhook/index.js', () => ({
  startAgentWorkflowForIssue: vi.fn(),
  handlePullRequest: vi.fn(),
  handlePRReview: vi.fn(),
  handleMentionCommandFromIssueComment: vi.fn(),
  handleIssueComment: vi.fn(),
}));

vi.mock('../../../webhook/automation/registry.js', () => ({
  GitHubEventAutomationRegistry: class MockRegistry {
    register() {}
    handle() {
      return Promise.resolve(false);
    }
  },
}));

vi.mock('../../../webhook/automation/route-handlers.js', () => ({
  registerAutomationHandlers: () => {},
}));

const mockProject = {
  project: {
    id: 'proj-1',
    name: 'test-project',
    workspacePath: '/workspaces/valid-ws',
    githubRepo: 'owner/repo',
  },
};

describe('Workspace-Webhook Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(verifyGitHubWebhook).mockReturnValue(true);
    app = express();
    app.use(express.json());
    app.use(express.raw({ type: '*/*' }));
    app.use('/api/:workspace_name/github', workspaceWebhookRoutes);
  });

  it('returns 404 when workspace has no project', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);

    const res = await request(app)
      .post('/api/unknown-workspace/github/event')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'ping')
      .set('X-Hub-Signature-256', 'sha256=abc')
      .send(Buffer.from('{}'))
      .expect(404);

    expect(res.body.error).toBe('Workspace not found');
    expect(res.body.message).toContain('No project found for workspace');
    expect(res.body.workspace).toBe('unknown-workspace');
    expect(projectService.getProjectByWorkspace).toHaveBeenCalledWith(
      expect.stringContaining('unknown-workspace')
    );
  });

  it('returns 401 when webhook signature is invalid', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(mockProject);
    vi.mocked(verifyGitHubWebhook).mockReturnValue(false);

    const res = await request(app)
      .post('/api/valid-ws/github/event')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'ping')
      .set('X-Hub-Signature-256', 'sha256=invalid')
      .send(Buffer.from('{}'))
      .expect(401);

    expect(res.body.error).toBe('Invalid webhook signature');
    expect(res.body.message).toContain('does not match');
  });

  it('returns 400 when X-GitHub-Event header is missing', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(mockProject);

    const res = await request(app)
      .post('/api/valid-ws/github/event')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', 'sha256=abc')
      .send(Buffer.from('{}'))
      .expect(400);

    expect(res.body.error).toBe('Missing event type');
    expect(res.body.message).toContain('X-GitHub-Event');
  });

  it('returns 200 pong for ping event when workspace is valid', async () => {
    vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(mockProject);

    const res = await request(app)
      .post('/api/valid-ws/github/event')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'ping')
      .set('X-Hub-Signature-256', 'sha256=abc')
      .send(Buffer.from('{}'))
      .expect(200);

    expect(res.body.status).toBe('ok');
    expect(res.body.message).toBe('pong');
    expect(res.body.workspace).toBe('valid-ws');
  });
});
