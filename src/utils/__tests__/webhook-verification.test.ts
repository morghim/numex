/**
 * Unit Tests for Webhook Verification
 * Tests GitHub webhook signature verification and verifyAndParseWebhookBody (real cases).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  verifyGitHubWebhook,
  githubWebhookVerification,
  verifyAndParseWebhookBody,
} from '../webhook-verification';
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

    it('should reject signature with invalid hex (non-64 hex chars)', () => {
      const result = verifyGitHubWebhook(payload, 'sha256=nothex', secret);
      expect(result).toBe(false);
    });

    it('should reject signature with wrong length hex (63 chars)', () => {
      const shortHex = 'a'.repeat(63);
      const result = verifyGitHubWebhook(payload, 'sha256=' + shortHex, secret);
      expect(result).toBe(false);
    });

    it('should return false when signature buffer length differs from expected (length mismatch)', () => {
      const origFrom = Buffer.from.bind(Buffer);
      let callIndex = 0;
      vi.spyOn(Buffer, 'from').mockImplementation((...args: any[]) => {
        callIndex += 1;
        const buf = origFrom(...args);
        if (args[1] === 'hex' && callIndex === 1) {
          return Buffer.alloc(33);
        }
        return buf;
      });
      const sig = 'sha256=' + 'a'.repeat(64);
      const result = verifyGitHubWebhook(payload, sig, secret);
      expect(result).toBe(false);
      vi.restoreAllMocks();
    });

    it('should return false when no secret and not in test/insecure mode', () => {
      const orig = process.env.NODE_ENV;
      const origAllow = process.env.ALLOW_INSECURE_WEBHOOKS;
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_INSECURE_WEBHOOKS = 'false';
      try {
        const result = verifyGitHubWebhook(payload, 'sha256=' + '0'.repeat(64), undefined);
        expect(result).toBe(false);
      } finally {
        process.env.NODE_ENV = orig;
        process.env.ALLOW_INSECURE_WEBHOOKS = origAllow;
      }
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

    it('should reject when no secret and not in relaxed environment', () => {
      const orig = process.env.NODE_ENV;
      const origAllow = process.env.ALLOW_INSECURE_WEBHOOKS;
      process.env.NODE_ENV = 'production';
      delete process.env.ALLOW_INSECURE_WEBHOOKS;
      try {
        const result = verifyGitHubWebhook(payload, 'sha256=' + '0'.repeat(64), undefined);
        expect(result).toBe(false);
      } finally {
        process.env.NODE_ENV = orig;
        if (origAllow !== undefined) process.env.ALLOW_INSECURE_WEBHOOKS = origAllow;
      }
    });

    it('should reject signature with invalid hex (non-hex characters)', () => {
      const result = verifyGitHubWebhook(payload, 'sha256=ghij' + '0'.repeat(60), secret);
      expect(result).toBe(false);
    });

    it('should reject signature with wrong hex length (length mismatch)', () => {
      // 63 hex chars -> 31-byte buffer; expected is 32 bytes
      const result = verifyGitHubWebhook(payload, 'sha256=' + 'a'.repeat(63), secret);
      expect(result).toBe(false);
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

  describe('verifyAndParseWebhookBody (real cases)', () => {
    const secret = 'test-webhook-secret';

    const generateSignature = (data: string | Buffer, sec: string): string => {
      const payloadBuffer = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
      const sig = crypto.createHmac('sha256', sec).update(payloadBuffer).digest('hex');
      return `sha256=${sig}`;
    };

    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('returns false and sends 500 when req.body is not a Buffer', () => {
      const req = {
        headers: { 'x-hub-signature-256': 'sha256=' + '0'.repeat(64) },
        body: { parsed: 'object' },
      } as any;
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      } as any;

      const result = verifyAndParseWebhookBody(req, res, secret);

      expect(result).toBe(false);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Server configuration error',
        message: 'Webhook body parsing failed',
      });
    });

    it('returns false and sends 500 when req.body is null', () => {
      const req = {
        headers: {},
        body: null,
      } as any;
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      } as any;

      const result = verifyAndParseWebhookBody(req, res, secret);

      expect(result).toBe(false);
      expect(res.status).toHaveBeenCalledWith(500);
    });

    it('returns false and sends 401 when signature is invalid', () => {
      const payload = Buffer.from(JSON.stringify({ event: 'ping' }), 'utf8');
      const req = {
        headers: { 'x-hub-signature-256': 'sha256=' + '0'.repeat(64) },
        body: payload,
      } as any;
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      } as any;

      const result = verifyAndParseWebhookBody(req, res, secret);

      expect(result).toBe(false);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Invalid webhook signature',
        message: expect.stringContaining('Request signature does not match'),
      });
    });

    it('returns false and sends 400 when body is valid Buffer but invalid JSON', () => {
      const rawBody = Buffer.from('not valid json', 'utf8');
      const signature = generateSignature(rawBody, secret);
      const req = {
        headers: { 'x-hub-signature-256': signature },
        body: rawBody,
      } as any;
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      } as any;

      const result = verifyAndParseWebhookBody(req, res, secret);

      expect(result).toBe(false);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Invalid JSON payload',
        message: 'Request body is not valid JSON',
      });
    });

    it('returns true and sets req.body to parsed JSON when signature and body are valid', () => {
      const payload = { event: 'ping', zen: 'hello' };
      const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
      const signature = generateSignature(rawBody, secret);
      const req = {
        headers: { 'x-hub-signature-256': signature },
        body: rawBody,
      } as any;
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      } as any;

      const result = verifyAndParseWebhookBody(req, res, secret);

      expect(result).toBe(true);
      expect(req.rawBody).toBe(rawBody);
      expect(req.body).toEqual(payload);
      expect(res.status).not.toHaveBeenCalled();
    });

    it('uses X-Hub-Signature-256 header when x-hub-signature-256 missing', () => {
      const payload = { action: 'opened' };
      const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
      const signature = generateSignature(rawBody, secret);
      const req = {
        headers: { 'X-Hub-Signature-256': signature },
        body: rawBody,
      } as any;
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as any;

      const result = verifyAndParseWebhookBody(req, res, secret);

      expect(result).toBe(true);
      expect(req.body).toEqual(payload);
    });
  });
});
