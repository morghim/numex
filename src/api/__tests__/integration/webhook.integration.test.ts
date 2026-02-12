/**
 * Integration Tests for Webhook Routes
 * Tests webhook handling with signature verification
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import webhookRoutes from '../../routes/webhook.routes.js';
import crypto from 'crypto';
import { config } from '../../../config/index.js';
import * as webhookHandlers from '../../../webhook/index.js';

vi.mock('../../../webhook/index.js', async () => {
  const actual = await vi.importActual('../../../webhook/index.js');
  return {
    ...actual,
    startAgentWorkflowForIssue: vi.fn(),
    handlePullRequest: vi.fn(),
    handlePRReview: vi.fn(),
    handleMentionCommandFromIssueComment: vi.fn(),
  };
});

describe('Webhook Integration Tests', () => {
  let app: express.Application;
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
