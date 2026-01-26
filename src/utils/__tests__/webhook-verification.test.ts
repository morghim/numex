/**
 * Unit Tests for Webhook Verification
 * Tests GitHub webhook signature verification
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { verifyGitHubWebhook, githubWebhookVerification } from '../webhook-verification';
import crypto from 'crypto';

describe('Webhook Verification', () => {
  describe('verifyGitHubWebhook', () => {
    const secret = 'test-webhook-secret';
    const payload = JSON.stringify({ test: 'data' });

    // Helper to generate valid signature
    const generateSignature = (data: string | Buffer, sec: string): string => {
      const payloadBuffer = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
      const sig = crypto.createHmac('sha256', sec).update(payloadBuffer).digest('hex');
      return `sha256=${sig}`;
    };

    it('should verify valid signature for string payload', () => {
      const signature = generateSignature(payload, secret);
      const result = verifyGitHubWebhook(payload, signature, secret);
      expect(result).toBe(true);
    });

    it('should verify valid signature for Buffer payload', () => {
      const payloadBuffer = Buffer.from(payload, 'utf8');
      const signature = generateSignature(payloadBuffer, secret);
      const result = verifyGitHubWebhook(payloadBuffer, signature, secret);
      expect(result).toBe(true);
    });

    it('should reject invalid signature', () => {
      const wrongSignature = 'sha256=0000000000000000000000000000000000000000000000000000000000000000';
      const result = verifyGitHubWebhook(payload, wrongSignature, secret);
      expect(result).toBe(false);
    });

    it('should reject signature without sha256 prefix', () => {
      const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
      const result = verifyGitHubWebhook(payload, sig, secret); // Missing 'sha256='
      expect(result).toBe(false);
    });

    it('should reject when signature is missing', () => {
      const result = verifyGitHubWebhook(payload, undefined, secret);
      expect(result).toBe(false);
    });

    it('should allow verification when secret is not configured', () => {
      // In development mode without secret
      const result = verifyGitHubWebhook(payload, undefined, undefined);
      expect(result).toBe(true); // Should allow but warn
    });

    it('should handle array of signatures (takes first)', () => {
      const signature = generateSignature(payload, secret);
      const signatures = [signature, 'sha256=other'];
      const result = verifyGitHubWebhook(payload, signatures, secret);
      expect(result).toBe(true);
    });

    it('should reject array with invalid first signature', () => {
      const validSig = generateSignature(payload, secret);
      // Use a properly formatted invalid signature (64 hex chars)
      const signatures = ['sha256=' + '0'.repeat(64), validSig]; // Invalid first, valid second
      const result = verifyGitHubWebhook(payload, signatures, secret);
      expect(result).toBe(false);
    });

    it('should verify different payload contents', () => {
      const payload1 = JSON.stringify({ event: 'push', data: 'test1' });
      const payload2 = JSON.stringify({ event: 'pull_request', data: 'test2' });

      const sig1 = generateSignature(payload1, secret);
      const sig2 = generateSignature(payload2, secret);

      expect(verifyGitHubWebhook(payload1, sig1, secret)).toBe(true);
      expect(verifyGitHubWebhook(payload2, sig2, secret)).toBe(true);
      
      // Wrong signature for payload
      expect(verifyGitHubWebhook(payload1, sig2, secret)).toBe(false);
      expect(verifyGitHubWebhook(payload2, sig1, secret)).toBe(false);
    });

    it('should verify with different secrets produce different signatures', () => {
      const secret1 = 'secret-one';
      const secret2 = 'secret-two';

      const sig1 = generateSignature(payload, secret1);
      const sig2 = generateSignature(payload, secret2);

      expect(sig1).not.toBe(sig2);
      expect(verifyGitHubWebhook(payload, sig1, secret1)).toBe(true);
      expect(verifyGitHubWebhook(payload, sig2, secret2)).toBe(true);
      expect(verifyGitHubWebhook(payload, sig1, secret2)).toBe(false);
      expect(verifyGitHubWebhook(payload, sig2, secret1)).toBe(false);
    });

    it('should handle empty payload', () => {
      const emptyPayload = '';
      const signature = generateSignature(emptyPayload, secret);
      const result = verifyGitHubWebhook(emptyPayload, signature, secret);
      expect(result).toBe(true);
    });

    it('should handle large payload', () => {
      const largePayload = JSON.stringify({ data: 'x'.repeat(10000) });
      const signature = generateSignature(largePayload, secret);
      const result = verifyGitHubWebhook(largePayload, signature, secret);
      expect(result).toBe(true);
    });

    it('should use timing-safe comparison', () => {
      // This test verifies that the function uses crypto.timingSafeEqual
      // We can't directly test timing, but we can verify it handles hex correctly
      const signature = generateSignature(payload, secret);
      
      // Valid signature
      expect(verifyGitHubWebhook(payload, signature, secret)).toBe(true);
      
      // Invalid signature (same length to test timing-safe comparison)
      const invalidSig = 'sha256=' + '0'.repeat(64);
      expect(verifyGitHubWebhook(payload, invalidSig, secret)).toBe(false);
    });
  });

  describe('githubWebhookVerification middleware', () => {
    const secret = 'test-webhook-secret';

    const generateSignature = (data: string | Buffer, sec: string): string => {
      const payloadBuffer = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
      const sig = crypto.createHmac('sha256', sec).update(payloadBuffer).digest('hex');
      return `sha256=${sig}`;
    };

    it('should call next() for valid signature', () => {
      const payload = JSON.stringify({ test: 'data' });
      const signature = generateSignature(payload, secret);

      const req = {
        headers: { 'x-hub-signature-256': signature },
        body: payload,
      };
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };
      const next = vi.fn();

      const middleware = githubWebhookVerification(secret);
      middleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should return 401 for invalid signature', () => {
      const payload = JSON.stringify({ test: 'data' });
      const invalidSignature = 'sha256=0000000000000000000000000000000000000000000000000000000000000000';

      const req = {
        headers: { 'x-hub-signature-256': invalidSignature },
        body: payload,
      };
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };
      const next = vi.fn();

      const middleware = githubWebhookVerification(secret);
      middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Invalid webhook signature',
        message: 'Request signature does not match expected signature',
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should handle case-insensitive header names', () => {
      const payload = JSON.stringify({ test: 'data' });
      const signature = generateSignature(payload, secret);

      // Test with uppercase header
      const req = {
        headers: { 'X-Hub-Signature-256': signature },
        body: payload,
      };
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };
      const next = vi.fn();

      const middleware = githubWebhookVerification(secret);
      middleware(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it('should return 401 when signature header is missing', () => {
      const payload = JSON.stringify({ test: 'data' });

      const req = {
        headers: {}, // No signature header
        body: payload,
      };
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };
      const next = vi.fn();

      const middleware = githubWebhookVerification(secret);
      middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    it('should allow requests when secret is not configured', () => {
      const payload = JSON.stringify({ test: 'data' });

      const req = {
        headers: {}, // No signature
        body: payload,
      };
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };
      const next = vi.fn();

      const middleware = githubWebhookVerification(undefined);
      middleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should work with Buffer body', () => {
      const payloadBuffer = Buffer.from(JSON.stringify({ test: 'data' }), 'utf8');
      const signature = generateSignature(payloadBuffer, secret);

      const req = {
        headers: { 'x-hub-signature-256': signature },
        body: payloadBuffer,
      };
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };
      const next = vi.fn();

      const middleware = githubWebhookVerification(secret);
      middleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });
  });
});
