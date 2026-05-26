/**
 * Integration Tests for Webhook Routes
 * Tests webhook handling with signature verification
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import * as expressNs from 'express';
import webhookRoutes from '../../routes/webhook.routes.js';
import * as crypto from 'crypto';

const express = ((expressNs as unknown as { default?: () => expressNs.Application }).default ?? expressNs) as () => expressNs.Application;
import { config } from '../../../config/index.js';
import * as webhookHandlers from '../../../webhook/index.js';
import { projectService } from '../../../services/project.service.js';

vi.mock('../../../webhook/index.js', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../../../webhook/index.js');
  return {
    ...(actual as object),
    startAgentWorkflowForIssue: vi.fn(),
    handlePullRequest: vi.fn(),
    handlePRReview: vi.fn(),
    handleMentionCommandFromIssueComment: vi.fn(),
  };
});

vi.mock('../../../services/project.service.js', () => ({
  projectService: {
    getProjectByGithubRepo: vi.fn(),
  },
}));

describe('Webhook Integration Tests', () => {
  let app: expressNs.Application;
  const secret = config.githubWebhookSecret || 'test-webhook-secret';

  // Helper to generate valid signature
  const generateSignature = (payload: string | Buffer): string => {
    const payloadBuffer = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
    const sig = crypto.createHmac('sha256', secret).update(payloadBuffer).digest('hex');
    return `sha256=${sig}`;
  };

  beforeEach(() => {
    app = express();
    // Webhook routes need raw body
    app.use(express.raw({ type: '*/*' }));
    app.use('/', webhookRoutes);
    vi.clearAllMocks();
  });

  describe('Webhook Signature Verification', () => {
    it('should accept valid webhook signature', async () => {
      const payload = JSON.stringify({ test: 'data' });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(200);

      expect(response.body).toHaveProperty('status', 'ok');
    });

    it('should reject invalid webhook signature', async () => {
      const payload = JSON.stringify({ test: 'data' });
      const invalidSignature = 'sha256=0000000000000000000000000000000000000000000000000000000000000000';

      await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', invalidSignature)
        .send(payload)
        .expect(401);
    });
  });

  describe('GitHub Ping Event', () => {
    it('should handle ping event correctly', async () => {
      const payload = JSON.stringify({ zen: 'test' });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', signature)
        .set('X-GitHub-Delivery', 'delivery-123')
        .set('X-GitHub-Hook-ID', 'hook-456')
        .send(payload)
        .expect(200);

      expect(response.body.status).toBe('ok');
      expect(response.body.message).toBe('pong');
      expect(response.body.deliveryId).toBe('delivery-123');
    });
  });

  describe('Issue Events', () => {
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
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(200);

      expect(response.body.status).toBe('ok');
    });

    it('should ignore issue labeled with non-trigger label', async () => {
      const payload = JSON.stringify({
        action: 'labeled',
        issue: { number: 123, title: 'Test' },
        repository: { full_name: 'owner/repo' },
        label: { name: 'bug' },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(200);

      expect(response.body.status).toBe('ignored');
      expect(response.body.message).toContain('not a trigger');
      expect(webhookHandlers.startAgentWorkflowForIssue).not.toHaveBeenCalled();
    });

    it('should trigger workflow on issue labeled with ready', async () => {
      vi.mocked(webhookHandlers.startAgentWorkflowForIssue).mockResolvedValue('workflow-id-123');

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

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(webhookHandlers.startAgentWorkflowForIssue).toHaveBeenCalled();
    });
  });

  describe('Pull Request Events', () => {
    it('should handle pull_request_review and call handlePRReview', async () => {
      vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(null);
      vi.mocked(webhookHandlers.handlePRReview).mockResolvedValue(undefined);
      vi.mocked(webhookHandlers.handleMentionCommandFromIssueComment).mockResolvedValue(undefined);

      const payload = JSON.stringify({
        action: 'submitted',
        pull_request: { number: 10, title: 'Test PR' },
        repository: { full_name: 'owner/repo' },
        review: { body: 'LGTM', state: 'approved' },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'pull_request_review')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
      await new Promise((r) => setImmediate(r));
      expect(webhookHandlers.handlePRReview).toHaveBeenCalled();
    });

    it('should handle pull request opened', async () => {
      vi.mocked(webhookHandlers.handlePullRequest).mockResolvedValue(undefined);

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

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'pull_request')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(webhookHandlers.handlePullRequest).toHaveBeenCalled();
    });
  });

  describe('Issue Comment Events', () => {
    it('should accept issue_comment without command and not call mention handler', async () => {
      const payload = JSON.stringify({
        action: 'created',
        issue: { number: 123 },
        comment: { body: 'Just a regular comment, no @bot command' },
        repository: { full_name: 'owner/repo' },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(webhookHandlers.handleMentionCommandFromIssueComment).not.toHaveBeenCalled();
    });

    it('should handle issue comment created', async () => {
      vi.mocked(webhookHandlers.handleMentionCommandFromIssueComment).mockResolvedValue(undefined);

      const payload = JSON.stringify({
        action: 'created',
        issue: {
          number: 123,
        },
        comment: {
          body: '@numrh-saas /continue',
        },
        repository: {
          full_name: 'owner/repo',
        },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(webhookHandlers.handleMentionCommandFromIssueComment).toHaveBeenCalled();
    });

    it('should route /proceed-to-plan to mention handler (Issue #90 discovery trigger)', async () => {
      vi.mocked(webhookHandlers.handleMentionCommandFromIssueComment).mockResolvedValue(undefined);

      const payload = JSON.stringify({
        action: 'created',
        issue: { number: 99 },
        comment: { body: '@numrh-saas /proceed-to-plan', user: { login: 'user1', type: 'User' } },
        repository: { full_name: 'owner/repo' },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(webhookHandlers.handleMentionCommandFromIssueComment).toHaveBeenCalledWith(
        expect.objectContaining({
          repo: 'owner/repo',
          issue: expect.objectContaining({ number: 99 }),
          comment: expect.objectContaining({ body: '@numrh-saas /proceed-to-plan' }),
        })
      );
    });

    it('should dispatch issue_comment with /validate-implementation to mention handler', async () => {
      vi.mocked(webhookHandlers.handleMentionCommandFromIssueComment).mockResolvedValue(undefined);

      const payload = JSON.stringify({
        action: 'created',
        issue: { number: 456 },
        comment: { body: '@numrh-saas /validate-implementation' },
        repository: { full_name: 'owner/repo' },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(webhookHandlers.handleMentionCommandFromIssueComment).toHaveBeenCalled();
    });

    it('should dispatch issue_comment with /fix-validate to mention handler', async () => {
      vi.mocked(webhookHandlers.handleMentionCommandFromIssueComment).mockResolvedValue(undefined);

      const payload = JSON.stringify({
        action: 'created',
        issue: { number: 456 },
        comment: { body: '@numrh-saas /fix-validate' },
        repository: { full_name: 'owner/repo' },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(webhookHandlers.handleMentionCommandFromIssueComment).toHaveBeenCalled();
    });
  });

  describe('Event-driven automation (Issue #88)', () => {
    it('should accept workflow_run and respond 202', async () => {
      const payload = JSON.stringify({
        action: 'completed',
        workflow_run: {
          conclusion: 'failure',
          name: 'CI',
          path: '.github/workflows/ci.yml',
          run_number: 1,
          id: 123,
          head_branch: 'main',
          head_sha: 'abc',
          html_url: 'https://github.com/owner/repo/actions/runs/123',
          url: 'https://api.github.com/owner/repo/actions/runs/123',
        },
        repository: { full_name: 'owner/repo' },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'workflow_run')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
    });

    it('should accept check_suite and respond 202', async () => {
      const payload = JSON.stringify({
        action: 'completed',
        check_suite: {
          conclusion: 'failure',
          id: 1,
          head_branch: 'main',
          head_sha: 'abc',
          url: 'https://api.github.com/owner/repo/check-suites/1',
          app: { name: 'GitHub Actions' },
        },
        repository: { full_name: 'owner/repo' },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'check_suite')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
    });

    it('should return 200 ignored for unknown event type', async () => {
      const payload = JSON.stringify({ repository: { full_name: 'owner/repo' } });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'deployment_status')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(200);

      expect(response.body.status).toBe('ignored');
      expect(response.body.message).toContain('not handled');
    });
  });

  describe('Error Handling', () => {
    it('should handle missing event header', async () => {
      const payload = JSON.stringify({ test: 'data' });
      const signature = generateSignature(payload);

      await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(400);
    });

    it('should handle invalid JSON payload', async () => {
      const invalidPayload = 'not valid json';
      const signature = generateSignature(invalidPayload);

      await request(app)
        .post('/')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', signature)
        .send(invalidPayload)
        .expect(400);
    });
  });
});
