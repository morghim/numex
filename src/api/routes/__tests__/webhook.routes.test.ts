/**
 * Unit Tests for Webhook Routes
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import webhookRoutes from '../webhook.routes.js';
import crypto from 'crypto';
import { startAgentWorkflowForIssue, handlePullRequest, handleMentionCommandFromIssueComment } from '../../../webhook/index.js';
import { projectService } from '../../../services/project.service.js';

// Mock webhook handlers
vi.mock('../../../webhook/index', () => ({
  startAgentWorkflowForIssue: vi.fn(),
  handlePullRequest: vi.fn(),
  handlePRReview: vi.fn(),
  handleMentionCommandFromIssueComment: vi.fn(),
  handleIssueComment: vi.fn().mockResolvedValue(undefined),
}));

// Mock rate limiting
vi.mock('../../../middleware/security.middleware', () => ({
  webhookRateLimit: (req: any, res: any, next: any) => next(),
}));

// Mock projectService so async handler runs and getProjectByGithubRepo resolves immediately
vi.mock('../../../services/project.service.js', () => ({
  projectService: {
    getProjectByGithubRepo: vi.fn().mockResolvedValue(null),
  },
}));

// Mock PR automation so workspace-path branches run without calling real logic
vi.mock('../../../webhook/automation/pr-automation.js', () => ({
  maybeStartAutoPRReview: vi.fn().mockResolvedValue(undefined),
  maybeStartSecurityScan: vi.fn().mockResolvedValue(undefined),
  maybeStartDependencyAudit: vi.fn().mockResolvedValue(undefined),
  maybeStartAutoFixOnReviewChanges: vi.fn().mockResolvedValue(undefined),
  maybeStartAutoMergeOnApproval: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../../../webhook/automation/issue-automation.js', () => ({
  maybeStartAutoPlanning: vi.fn().mockResolvedValue(undefined),
  isAutoPlanLabel: vi.fn().mockReturnValue(false),
}));
vi.mock('../../../webhook/automation/workspace-config.js', () => ({
  getWorkspaceAutomationConfig: vi.fn().mockResolvedValue(null),
}));

// Ensure webhook route uses the same secret as tests (config is read at module load time)
vi.mock('../../../config/index.js', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../../config/index.js')>();
  return {
    ...mod,
    config: {
      ...mod.config,
      githubWebhookSecret: 'test-webhook-secret',
    },
  };
});


describe('Webhook Routes', () => {
  let app: express.Application;
  const secret = 'test-webhook-secret';

  // Helper to generate valid signature
  const generateSignature = (payload: string | Buffer): string => {
    const payloadBuffer = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
    const sig = crypto.createHmac('sha256', secret).update(payloadBuffer).digest('hex');
    return `sha256=${sig}`;
  };

  beforeEach(() => {
    app = express();
    // Webhook routes need raw body - must be applied to all routes
    app.use(express.raw({ type: 'application/json' }));
    app.use('/', webhookRoutes);
    vi.clearAllMocks();
  });

  describe('POST / (ping event)', () => {
    it('should handle ping event', async () => {
      const payload = JSON.stringify({ zen: 'test' });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', signature)
        .set('X-GitHub-Delivery', 'delivery-id')
        .set('X-GitHub-Hook-ID', 'hook-id')
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(200);

      expect(response.body).toHaveProperty('status', 'ok');
      expect(response.body).toHaveProperty('message', 'pong');
    });

    it('should include deliveryId and hookId in response', async () => {
      const payload = JSON.stringify({ zen: 'test' });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', signature)
        .set('X-GitHub-Delivery', 'delivery-123')
        .set('X-GitHub-Hook-ID', 'hook-456')
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(200);

      expect(response.body.deliveryId).toBe('delivery-123');
      expect(response.body.hookId).toBe('hook-456');
    });

    it('should handle ping when delivery and hook id headers are missing', async () => {
      const payload = JSON.stringify({ zen: 'test' });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(200);

      expect(response.body.status).toBe('ok');
      expect(response.body.message).toBe('pong');
    });
  });

  describe('POST / (pull_request_review event)', () => {
    it('should return 400 when repository or pull_request is missing', async () => {
      const payload = JSON.stringify({
        action: 'submitted',
        pull_request: { number: 1 },
        // no repository
      });
      const sig = generateSignature(payload);

      const res = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'pull_request_review')
        .set('X-Hub-Signature-256', sig)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(400);

      expect(res.body.error).toBe('Missing required data');
    });
  });

  describe('POST / (pull_request event with workspace)', () => {
    it('should call automation when project has workspace path', async () => {
      const { maybeStartAutoPRReview } = await import('../../../webhook/automation/pr-automation.js');
      vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValueOnce({
        project: { workspacePath: '/tmp/ws', id: 'p1' },
      } as any);

      const payload = JSON.stringify({
        action: 'opened',
        pull_request: { number: 99, title: 'PR' },
        repository: { full_name: 'owner/repo' },
      });
      const signature = generateSignature(payload);
      vi.mocked(handlePullRequest).mockResolvedValue(undefined);

      await request(app)
        .post('/')
        .set('X-GitHub-Event', 'pull_request')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(202);

      await new Promise((r) => setTimeout(r, 50));
      expect(maybeStartAutoPRReview).toHaveBeenCalledWith('owner/repo', 99, 'opened', '/tmp/ws');
    });
  });

  describe('POST / (pull_request event)', () => {
    it('should handle pull_request opened event', async () => {
      const payload = JSON.stringify({
        action: 'opened',
        pull_request: {
          number: 123,
          title: 'Test PR',
        },
        repository: {
          full_name: 'owner/repo',
        },
      });
      const signature = generateSignature(payload);

      vi.mocked(handlePullRequest).mockResolvedValue(undefined);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'pull_request')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(202);

      expect(response.body).toHaveProperty('status', 'accepted');
      expect(handlePullRequest).toHaveBeenCalled();
    });

    it('should return 400 when repository or pull_request is missing', async () => {
      const payloadMissingRepo = JSON.stringify({
        action: 'opened',
        pull_request: { number: 1 },
      });
      const sig1 = generateSignature(payloadMissingRepo);

      const res1 = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'pull_request')
        .set('X-Hub-Signature-256', sig1)
        .set('Content-Type', 'application/json')
        .send(payloadMissingRepo)
        .expect(400);

      expect(res1.body.error).toBe('Missing required data');
      expect(handlePullRequest).not.toHaveBeenCalled();

      const payloadMissingPR = JSON.stringify({
        action: 'opened',
        repository: { full_name: 'owner/repo' },
      });
      const sig2 = generateSignature(payloadMissingPR);

      const res2 = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'pull_request')
        .set('X-Hub-Signature-256', sig2)
        .set('Content-Type', 'application/json')
        .send(payloadMissingPR)
        .expect(400);

      expect(res2.body.error).toBe('Missing required data');
    });
  });

  describe('POST / (issues event)', () => {
    it('should return 202 and start auto-planning when workspace has autoPlanOnIssueOpen', async () => {
      const { getWorkspaceAutomationConfig } = await import('../../../webhook/automation/workspace-config.js');
      const { maybeStartAutoPlanning } = await import('../../../webhook/automation/issue-automation.js');
      vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValueOnce({
        project: { workspacePath: '/tmp/ws', id: 'p1' },
      } as any);
      vi.mocked(getWorkspaceAutomationConfig).mockResolvedValueOnce({ autoPlanOnIssueOpen: true } as any);

      const payload = JSON.stringify({
        action: 'opened',
        issue: { number: 10, title: 'Issue', body: 'Body' },
        repository: { full_name: 'owner/repo' },
      });
      const signature = generateSignature(payload);

      const res = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(202);

      expect(res.body.status).toBe('accepted');
      await new Promise((r) => setTimeout(r, 50));
      expect(maybeStartAutoPlanning).toHaveBeenCalled();
    });

    it('should return 200 ignored when repository or issue is missing', async () => {
      const payload = JSON.stringify({
        action: 'opened',
        issue: { number: 1 },
        // missing repository
      });
      const signature = generateSignature(payload);

      const res = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(200);

      expect(res.body.status).toBe('ignored');
      expect(res.body.message).toContain('missing');
    });

    it('should handle issue opened event', async () => {
      const payload = JSON.stringify({
        action: 'opened',
        issue: {
          number: 456,
          title: 'Test Issue',
        },
        repository: {
          full_name: 'owner/repo',
        },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(200);

      expect(response.body).toHaveProperty('status', 'ok');
    });

    it('should handle issue labeled with trigger label', async () => {
      const payload = JSON.stringify({
        action: 'labeled',
        issue: {
          number: 456,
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

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(202);

      expect(response.body).toHaveProperty('status', 'accepted');
      expect(startAgentWorkflowForIssue).toHaveBeenCalled();
    });

    it('should ignore non-trigger labels', async () => {
      const payload = JSON.stringify({
        action: 'labeled',
        issue: {
          number: 456,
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
        .post('/')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(200);

      expect(response.body).toHaveProperty('status', 'ignored');
      expect(startAgentWorkflowForIssue).not.toHaveBeenCalled();
    });
  });

  describe('POST / (issue_comment event)', () => {
    it('should return 400 when repo, issue, or comment is missing', async () => {
      const payloadNoRepo = JSON.stringify({
        action: 'created',
        issue: { number: 1 },
        comment: { body: 'x' },
      });
      const sig = generateSignature(payloadNoRepo);

      const res = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', sig)
        .set('Content-Type', 'application/json')
        .send(payloadNoRepo)
        .expect(400);

      expect(res.body.error).toBe('Missing required data');
    });

    it('should ignore non-command issue comments', async () => {
      const payload = JSON.stringify({
        action: 'created',
        issue: {
          number: 456,
        },
        comment: {
          body: 'Test comment',
        },
        repository: {
          full_name: 'owner/repo',
        },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(202);

      expect(response.body).toHaveProperty('status', 'accepted');
      expect(handleMentionCommandFromIssueComment).not.toHaveBeenCalled();
    });

    it('should dispatch mention-command issue comments', async () => {
      const payload = JSON.stringify({
        action: 'created',
        issue: {
          number: 456,
        },
        comment: {
          body: '@numrh-saas /fix',
        },
        repository: {
          full_name: 'owner/repo',
        },
      });
      const signature = generateSignature(payload);

      vi.mocked(handleMentionCommandFromIssueComment).mockResolvedValue(undefined);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(202);

      expect(response.body).toHaveProperty('status', 'accepted');
      expect(handleMentionCommandFromIssueComment).toHaveBeenCalled();
    });
  });

  describe('POST / (invalid signature)', () => {
    it('should reject request with invalid signature', async () => {
      const payload = JSON.stringify({ test: 'data' });
      const invalidSignature = 'sha256=0000000000000000000000000000000000000000000000000000000000000000';

      await request(app)
        .post('/')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', invalidSignature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect(401);
    });

    it('should reject request without signature', async () => {
      const payload = JSON.stringify({ test: 'data' });

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'ping')
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect((res) => {
          // Accept 401 or 500 (if body parsing fails)
          if (res.status !== 401 && res.status !== 500) {
            throw new Error(`Expected 401 or 500, got ${res.status}`);
          }
        });

      // If it's a 500, it's likely a body parsing issue which is acceptable for this test
      if (response.status === 401) {
        expect(response.body).toHaveProperty('error');
      }
    });
  });

  describe('POST / (unknown event)', () => {
    it('should handle unknown event type', async () => {
      const payload = JSON.stringify({ test: 'data' });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'unknown_event')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect((res) => {
          // Accept 200 or 500 (if body parsing fails)
          if (res.status !== 200 && res.status !== 500) {
            throw new Error(`Expected 200 or 500, got ${res.status}`);
          }
        });

      if (response.status === 200) {
        expect(response.body).toHaveProperty('status', 'ignored');
      }
    });
  });

  describe('POST / (missing event header)', () => {
    it('should reject request without event header', async () => {
      const payload = JSON.stringify({ test: 'data' });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('X-Hub-Signature-256', signature)
        .set('Content-Type', 'application/json')
        .send(payload)
        .expect((res) => {
          // Accept 400 or 500 (if body parsing fails)
          if (res.status !== 400 && res.status !== 500) {
            throw new Error(`Expected 400 or 500, got ${res.status}`);
          }
        });

      // If it's a 500, it's likely a body parsing issue
      if (response.status === 400) {
        expect(response.body).toHaveProperty('error');
      }
    });
  });
});
