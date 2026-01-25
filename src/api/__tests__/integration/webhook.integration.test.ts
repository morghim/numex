/**
 * Integration Tests for Webhook Routes
 * Tests webhook handling with signature verification
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import webhookRoutes from '../../routes/webhook.routes.js';
import crypto from 'crypto';

describe('Webhook Integration Tests', () => {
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
    // Webhook routes need raw body
    app.use((req, res, next) => {
      if (req.path === '/') {
        express.raw({ type: 'application/json' })(req, res, next);
      } else {
        express.json()(req, res, next);
      }
    });
    app.use('/', webhookRoutes);
    process.env.GITHUB_WEBHOOK_SECRET = secret;
    vi.clearAllMocks();
  });

  describe('Webhook Signature Verification', () => {
    it('should accept valid webhook signature', async () => {
      const payload = JSON.stringify({ test: 'data' });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', signature)
        .send(Buffer.from(payload))
        .expect(200);

      expect(response.body).toHaveProperty('status', 'ok');
    });

    it('should reject invalid webhook signature', async () => {
      const payload = JSON.stringify({ test: 'data' });
      const invalidSignature = 'sha256=0000000000000000000000000000000000000000000000000000000000000000';

      await request(app)
        .post('/')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', invalidSignature)
        .send(Buffer.from(payload))
        .expect(401);
    });
  });

  describe('GitHub Ping Event', () => {
    it('should handle ping event correctly', async () => {
      const payload = JSON.stringify({ zen: 'test' });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', signature)
        .set('X-GitHub-Delivery', 'delivery-123')
        .set('X-GitHub-Hook-ID', 'hook-456')
        .send(Buffer.from(payload))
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
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .send(Buffer.from(payload))
        .expect(200);

      expect(response.body.status).toBe('ok');
    });

    it('should trigger workflow on issue labeled with ready', async () => {
      const { startAgentWorkflowForIssue } = await import('../../../webhook-server.js');
      vi.mocked(startAgentWorkflowForIssue).mockResolvedValue('workflow-id-123');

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
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .send(Buffer.from(payload))
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(startAgentWorkflowForIssue).toHaveBeenCalled();
    });
  });

  describe('Pull Request Events', () => {
    it('should handle pull request opened', async () => {
      const { handlePullRequest } = await import('../../../webhook-server.js');
      vi.mocked(handlePullRequest).mockResolvedValue(undefined);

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
        .set('X-GitHub-Event', 'pull_request')
        .set('X-Hub-Signature-256', signature)
        .send(Buffer.from(payload))
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(handlePullRequest).toHaveBeenCalled();
    });
  });

  describe('Issue Comment Events', () => {
    it('should handle issue comment created', async () => {
      const { handleIssueComment } = await import('../../../webhook-server.js');
      vi.mocked(handleIssueComment).mockResolvedValue(undefined);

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

      const response = await request(app)
        .post('/')
        .set('X-GitHub-Event', 'issue_comment')
        .set('X-Hub-Signature-256', signature)
        .send(Buffer.from(payload))
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(handleIssueComment).toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('should handle missing event header', async () => {
      const payload = JSON.stringify({ test: 'data' });
      const signature = generateSignature(payload);

      await request(app)
        .post('/')
        .set('X-Hub-Signature-256', signature)
        .send(Buffer.from(payload))
        .expect(400);
    });

    it('should handle invalid JSON payload', async () => {
      const invalidPayload = 'not valid json';
      const signature = generateSignature(invalidPayload);

      await request(app)
        .post('/')
        .set('X-GitHub-Event', 'ping')
        .set('X-Hub-Signature-256', signature)
        .send(Buffer.from(invalidPayload))
        .expect(400);
    });
  });
});
