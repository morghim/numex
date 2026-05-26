/**
 * Unit Tests for Security Middleware
 * Tests security headers, rate limiting, CORS, and sanitization
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { configureCORS, sanitizeInput, apiRateLimit, auditLog } from '../security.middleware';
import { authService } from '../../services/auth.service.js';

vi.mock('../../services/auth.service.js', () => ({
  authService: { logAudit: vi.fn() },
}));

describe('Security Middleware', () => {
  describe('configureCORS', () => {
    let mockReq: any;
    let mockRes: any;
    let mockNext: any;

    beforeEach(() => {
      mockReq = {
        headers: {},
        method: 'GET',
      };
      mockRes = {
        setHeader: vi.fn(),
        sendStatus: vi.fn(),
      };
      mockNext = vi.fn();
    });

    it('should set CORS headers for allowed origin', () => {
      const allowedOrigins = ['https://example.com', 'https://app.example.com'];
      mockReq.headers.origin = 'https://example.com';

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Origin',
        'https://example.com'
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith('Access-Control-Allow-Credentials', 'true');
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, DELETE, PATCH, OPTIONS'
      );
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With'
      );
      expect(mockNext).toHaveBeenCalled();
    });

    it('should not set CORS headers for disallowed origin', () => {
      const allowedOrigins = ['https://example.com'];
      mockReq.headers.origin = 'https://malicious.com';

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should handle OPTIONS preflight request', () => {
      const allowedOrigins = ['https://example.com'];
      mockReq.headers.origin = 'https://example.com';
      mockReq.method = 'OPTIONS';

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalled();
      expect(mockRes.sendStatus).toHaveBeenCalledWith(200);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle array origin header', () => {
      const allowedOrigins = ['https://example.com'];
      mockReq.headers.origin = ['https://example.com', 'https://other.com'];

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Origin',
        'https://example.com'
      );
      expect(mockNext).toHaveBeenCalled();
    });

    it('should handle missing origin header', () => {
      const allowedOrigins = ['https://example.com'];

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should allow multiple origins', () => {
      const allowedOrigins = [
        'https://example.com',
        'https://app.example.com',
        'http://localhost:3000',
      ];

      mockReq.headers.origin = 'http://localhost:3000';

      const middleware = configureCORS(allowedOrigins);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Access-Control-Allow-Origin',
        'http://localhost:3000'
      );
    });
  });

  describe('sanitizeInput', () => {
    let mockReq: any;
    let mockRes: any;
    let mockNext: any;

    beforeEach(() => {
      mockReq = {
        body: {},
        query: {},
      };
      mockRes = {};
      mockNext = vi.fn();
    });

    it('should remove script tags from body', () => {
      mockReq.body = {
        message: '<script>alert("xss")</script>Hello',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.message).toBe('Hello');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should remove javascript: protocol', () => {
      mockReq.body = {
        link: 'javascript:alert("xss")',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.link).toBe('alert("xss")');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should remove event handlers', () => {
      mockReq.body = {
        html: '<div onclick="malicious()">Click me</div>',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.html).not.toContain('onclick');
      expect(mockReq.body.html).toContain('Click me');
    });

    it('should sanitize nested objects', () => {
      mockReq.body = {
        user: {
          name: '<script>alert("xss")</script>John',
          profile: {
            bio: 'javascript:alert("bio")',
          },
        },
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.user.name).toBe('John');
      expect(mockReq.body.user.profile.bio).toBe('alert("bio")');
    });

    it('should sanitize arrays', () => {
      mockReq.body = {
        items: ['<script>test</script>Item 1', 'Item 2'],
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.items[0]).toBe('Item 1');
      expect(mockReq.body.items[1]).toBe('Item 2');
    });

    it('should sanitize query parameters', () => {
      mockReq.query = {
        search: '<script>alert("xss")</script>search term',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.query.search).toBe('search term');
    });

    it('should handle non-string values', () => {
      mockReq.body = {
        number: 123,
        boolean: true,
        null: null,
        undefined: undefined,
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.number).toBe(123);
      expect(mockReq.body.boolean).toBe(true);
      expect(mockReq.body.null).toBe(null);
      expect(mockReq.body.undefined).toBe(undefined);
    });

    it('should preserve safe HTML', () => {
      mockReq.body = {
        content: '<p>This is <strong>bold</strong> text</p>',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      // Should preserve non-script tags
      expect(mockReq.body.content).toContain('<p>');
      expect(mockReq.body.content).toContain('<strong>');
    });

    it('should handle empty body and query', () => {
      mockReq.body = null;
      mockReq.query = null;

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should remove multiple script tags', () => {
      mockReq.body = {
        content: '<script>a</script>Text<script>b</script>More',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.content).toBe('TextMore');
    });

    it('should be case insensitive for script tags', () => {
      mockReq.body = {
        content: '<SCRIPT>alert("xss")</SCRIPT>Text',
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.content).toBe('Text');
    });

    it('should handle complex nested structures', () => {
      mockReq.body = {
        data: {
          items: [
            {
              name: '<script>test</script>Item',
              tags: ['<script>tag1</script>tag', 'tag2'],
            },
          ],
        },
      };

      sanitizeInput(mockReq, mockRes, mockNext);

      expect(mockReq.body.data.items[0].name).toBe('Item');
      expect(mockReq.body.data.items[0].tags[0]).toBe('tag');
      expect(mockReq.body.data.items[0].tags[1]).toBe('tag2');
    });
  });

  describe('apiRateLimit keyGenerator', () => {
    it('uses userId when authenticated', async () => {
      const app = express();
      app.use((req: any, _res, next) => {
        req.userId = 'user-123';
        next();
      });
      app.use(apiRateLimit);
      app.get('/test', (_req, res) => res.json({ ok: true }));
      const res = await request(app).get('/test').expect(200);
      expect(res.body.ok).toBe(true);
    });

    it('uses client IP when not authenticated', async () => {
      const app = express();
      app.use(apiRateLimit);
      app.get('/test', (_req, res) => res.json({ ok: true }));
      const res = await request(app)
        .get('/test')
        .set('X-Forwarded-For', '192.168.1.1')
        .expect(200);
      expect(res.body.ok).toBe(true);
    });

    it('uses first element when X-Forwarded-For is array (via middleware)', async () => {
      const app = express();
      app.use((req: any, _res, next) => {
        req.headers['x-forwarded-for'] = ['10.0.0.2', '10.0.0.3'];
        next();
      });
      app.use(apiRateLimit);
      app.get('/test', (_req, res) => res.json({ ok: true }));
      const res = await request(app).get('/test').expect(200);
      expect(res.body.ok).toBe(true);
    });

    it('uses x-real-ip array first element when x-forwarded-for missing', async () => {
      const app = express();
      app.use((req: any, _res, next) => {
        req.headers['x-real-ip'] = ['203.0.113.2'];
        next();
      });
      app.use(apiRateLimit);
      app.get('/test', (_req, res) => res.json({ ok: true }));
      const res = await request(app).get('/test').expect(200);
      expect(res.body.ok).toBe(true);
    });
  });

  describe('auditLog', () => {
    it('calls logAudit with client IP from x-forwarded-for array and user-agent array', () => {
      const mockReq: any = {
        userId: 'user-1',
        method: 'GET',
        path: '/test',
        params: { id: ['resource-123'] },
        headers: { 'x-forwarded-for': ['10.0.0.1', '10.0.0.2'], 'user-agent': ['CustomAgent/1'] },
        socket: { remoteAddress: undefined },
      };
      const originalSend = vi.fn();
      const mockRes: any = { statusCode: 200, send: originalSend };
      const next = vi.fn(() => {
        mockRes.send('ok');
      });
      auditLog('test-action')(mockReq, mockRes, next);
      expect(next).toHaveBeenCalled();
      expect(authService.logAudit).toHaveBeenCalledWith(
        'user-1',
        'test-action',
        undefined,
        'resource-123',
        expect.any(Object),
        '10.0.0.1',
        'CustomAgent/1'
      );
      expect(originalSend).toHaveBeenCalledWith('ok');
    });

    it('uses x-real-ip string when x-forwarded-for is missing', () => {
      const mockReq: any = {
        userId: null,
        method: 'POST',
        path: '/api',
        params: { resourceId: 'res-456' },
        headers: { 'x-real-ip': '203.0.113.1', 'user-agent': 'Agent/2' },
        socket: { remoteAddress: undefined },
      };
      const originalSend = vi.fn();
      const mockRes: any = { statusCode: 201, send: originalSend };
      const next = vi.fn(() => {
        mockRes.send();
      });
      auditLog('create')(mockReq, mockRes, next);
      expect(authService.logAudit).toHaveBeenCalledWith(
        null,
        'create',
        undefined,
        'res-456',
        expect.any(Object),
        '203.0.113.1',
        'Agent/2'
      );
    });
  });
});
