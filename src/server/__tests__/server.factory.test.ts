/**
 * Unit Tests for Server Factory
 *
 * Verifies Express app creation, middleware pipeline, and configuration.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// Mock security middleware
vi.mock('../../middleware/security.middleware.js', () => ({
  securityHeaders: vi.fn((_req: any, _res: any, next: any) => next()),
  apiRateLimit: vi.fn((_req: any, _res: any, next: any) => next()),
  configureCORS: vi.fn(() => (_req: any, _res: any, next: any) => next()),
  sanitizeInput: vi.fn((_req: any, _res: any, next: any) => next()),
}));

// Mock logger
vi.mock('../../utils/logger.js', () => ({
  logger: {
    http: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));

import { createServer, applyErrorHandling, applyHealthCheck, applyRateLimiting } from '../server.factory.js';
import { configureCORS, sanitizeInput, securityHeaders } from '../../middleware/security.middleware.js';

describe('Server Factory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createServer', () => {
    it('should create an Express app', () => {
      const app = createServer();
      expect(app).toBeDefined();
      expect(typeof app.listen).toBe('function');
      expect(typeof app.use).toBe('function');
    });

    it('should configure CORS with default origins', () => {
      delete process.env.ALLOWED_ORIGINS;
      createServer();
      expect(configureCORS).toHaveBeenCalledWith(
        expect.arrayContaining(['http://localhost:5173', 'http://localhost:3000', 'http://localhost:8081'])
      );
    });

    it('should configure CORS from ALLOWED_ORIGINS env var', () => {
      process.env.ALLOWED_ORIGINS = 'https://prod.example.com,https://staging.example.com';
      createServer();
      expect(configureCORS).toHaveBeenCalledWith(['https://prod.example.com', 'https://staging.example.com']);
      delete process.env.ALLOWED_ORIGINS;
    });

    it('should configure CORS with custom origins', () => {
      createServer({ allowedOrigins: ['https://custom.example.com'] });
      expect(configureCORS).toHaveBeenCalledWith(['https://custom.example.com']);
    });

    it('should parse JSON body', async () => {
      const app = createServer();
      app.post('/test', (req, res) => {
        res.json({ received: req.body });
      });

      const response = await request(app)
        .post('/test')
        .send({ hello: 'world' })
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(200);
      expect(response.body.received).toEqual({ hello: 'world' });
    });

    it('should parse URL-encoded body', async () => {
      const app = createServer();
      app.post('/test', (req, res) => {
        res.json({ received: req.body });
      });

      const response = await request(app)
        .post('/test')
        .send('name=test&value=123')
        .set('Content-Type', 'application/x-www-form-urlencoded');

      expect(response.status).toBe(200);
      expect(response.body.received).toEqual({ name: 'test', value: '123' });
    });

    it('should use raw body parser for paths matching rawBodyPaths', async () => {
      const app = createServer({
        rawBodyPaths: [(path) => path === '/api/webhook' || path.endsWith('/webhook')],
      });
      app.post('/api/webhook', (req, res) => {
        const isBuffer = Buffer.isBuffer(req.body);
        const length = isBuffer ? req.body.length : 0;
        res.json({ raw: isBuffer, length });
      });

      const body = JSON.stringify({ event: 'push' });
      const response = await request(app)
        .post('/api/webhook')
        .set('Content-Type', 'application/json')
        .send(body);

      expect(response.status).toBe(200);
      expect(response.body.raw).toBe(true);
      expect(response.body.length).toBeGreaterThan(0);
    });

    it('should skip CORS for raw-body paths so webhook signature verification can read body', async () => {
      const corsMiddlewareFn = vi.fn((_req: any, _res: any, next: any) => next());
      vi.mocked(configureCORS).mockReturnValueOnce(corsMiddlewareFn);
      const app = createServer({ rawBodyPaths: [(path) => path === '/api/webhook'] });
      app.post('/api/webhook', (_req, res) => res.json({ ok: true }));
      await request(app)
        .post('/api/webhook')
        .set('Content-Type', 'application/json')
        .send('{}');
      expect(corsMiddlewareFn).not.toHaveBeenCalled();
    });

    it('calls sanitizeInput and securityHeaders for non-raw-body paths', async () => {
      const app = createServer({ rawBodyPaths: [] });
      app.get('/api/any', (_req, res) => res.json({ ok: true }));
      await request(app).get('/api/any').expect(200);
      expect(sanitizeInput).toHaveBeenCalled();
      expect(securityHeaders).toHaveBeenCalled();
    });

    it('uses else branch for body parser when path is not in rawBodyPaths', async () => {
      const app = createServer({ rawBodyPaths: [(path) => path === '/only/raw'] });
      app.post('/api/normal', (req, res) => res.json({ body: req.body }));
      const res = await request(app)
        .post('/api/normal')
        .set('Content-Type', 'application/json')
        .send({ a: 1 });
      expect(res.status).toBe(200);
      expect(res.body.body).toEqual({ a: 1 });
    });
  });

  describe('applyHealthCheck', () => {
    it('should respond with 200 and status ok', async () => {
      const app = createServer();
      applyHealthCheck(app);

      const response = await request(app).get('/health');
      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ok');
      expect(response.body.timestamp).toBeDefined();
    });

    it('should include extra fields', async () => {
      const app = createServer();
      applyHealthCheck(app, { version: '1.0.0', service: 'test' });

      const response = await request(app).get('/health');
      expect(response.status).toBe(200);
      expect(response.body.version).toBe('1.0.0');
      expect(response.body.service).toBe('test');
    });
  });

  describe('applyErrorHandling', () => {
    it('should return 404 for unknown routes', async () => {
      const app = createServer();
      applyErrorHandling(app);

      const response = await request(app).get('/nonexistent');
      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Not found');
      expect(response.body.path).toBe('/nonexistent');
    });

    it('should return 500 for server errors', async () => {
      const app = createServer();
      app.get('/fail', () => {
        throw new Error('test error');
      });
      applyErrorHandling(app);

      const response = await request(app).get('/fail');
      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Internal server error');
    });

    it('should include error message in development mode', async () => {
      const prevEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';

      const app = createServer();
      app.get('/fail', () => {
        throw new Error('detailed error');
      });
      applyErrorHandling(app);

      const response = await request(app).get('/fail');
      expect(response.status).toBe(500);
      expect(response.body.message).toBe('detailed error');

      process.env.NODE_ENV = prevEnv;
    });

    it('should not include error message in production mode', async () => {
      const prevEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const app = createServer();
      app.get('/fail', () => {
        throw new Error('secret error');
      });
      applyErrorHandling(app);

      const response = await request(app).get('/fail');
      expect(response.status).toBe(500);
      expect(response.body.message).toBeUndefined();

      process.env.NODE_ENV = prevEnv;
    });
  });

  describe('applyRateLimiting', () => {
    it('should apply rate limiting to API routes', async () => {
      const { apiRateLimit } = await import('../../middleware/security.middleware.js');
      const app = createServer();
      applyRateLimiting(app);
      app.get('/api/test', (_req, res) => res.json({ ok: true }));
      applyErrorHandling(app);

      await request(app).get('/api/test');
      expect(apiRateLimit).toHaveBeenCalled();
    });

    it('should skip rate limiting for health endpoint', async () => {
      const { apiRateLimit } = await import('../../middleware/security.middleware.js');
      (apiRateLimit as any).mockClear();

      const app = createServer();
      applyRateLimiting(app);
      applyHealthCheck(app);

      await request(app).get('/health');
      expect(apiRateLimit).not.toHaveBeenCalled();
    });

    it('should skip rate limiting for /assets and /', async () => {
      const { apiRateLimit } = await import('../../middleware/security.middleware.js');
      (apiRateLimit as any).mockClear();

      const app = createServer();
      app.get('/assets/logo.png', (_req, res) => res.status(204).send());
      app.get('/', (_req, res) => res.json({ root: true }));
      applyRateLimiting(app);
      applyErrorHandling(app);

      await request(app).get('/assets/logo.png');
      await request(app).get('/');
      expect(apiRateLimit).not.toHaveBeenCalled();
    });

    it('should skip rate limiting for non-API paths', async () => {
      const { apiRateLimit } = await import('../../middleware/security.middleware.js');
      (apiRateLimit as any).mockClear();

      const app = createServer();
      app.get('/some/other/path', (_req, res) => res.json({ ok: true }));
      applyRateLimiting(app);
      applyErrorHandling(app);

      await request(app).get('/some/other/path');
      expect(apiRateLimit).not.toHaveBeenCalled();
    });
  });

  describe('applyErrorHandling 404 guard', () => {
    it('should not send 404 when response already sent', async () => {
      const app = createServer();
      app.use((_req, res, next) => {
        res.status(200).end();
        next();
      });
      applyErrorHandling(app);

      const response = await request(app).get('/already-sent');
      expect(response.status).toBe(200);
    });
  });
});
