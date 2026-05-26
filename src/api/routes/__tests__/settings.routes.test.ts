/**
 * Unit Tests for Settings Routes
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import { config as originalConfig } from '../../../config/index.js';
import settingsRoutes from '../settings.routes.js';

// Override config.githubWebhookSecret for health branch coverage (both configured / not configured)
let mockWebhookSecret: string | undefined;
vi.mock('../../../config/index.js', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../../config/index.js')>();
  return {
    config: new Proxy(orig.config, {
      get(target, prop) {
        if (prop === 'githubWebhookSecret') return mockWebhookSecret ?? target.githubWebhookSecret;
        return (target as any)[prop];
      },
    }),
  };
});

// Mock authenticate middleware
vi.mock('../../../middleware/auth.middleware', async () => {
  const actual = await vi.importActual('../../../middleware/auth.middleware');
  return {
    ...actual,
    authenticate: (req: any, res: any, next: any) => {
      req.userId = 'test-user-id';
      req.user = { id: 'test-user-id', status: 'active' };
      next();
    },
  };
});

// Mock audit log
vi.mock('../../../middleware/security.middleware', () => ({
  auditLog: (_action: string) => (req: any, res: any, next: any) => next(),
}));

describe('Settings Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/settings', settingsRoutes);
    vi.clearAllMocks();
  });

  describe('GET /api/settings', () => {
    it('should get application settings', async () => {
      const response = await request(app)
        .get('/api/settings')
        .expect(200);

      expect(response.body).toHaveProperty('settings');
      expect(response.body.settings).toHaveProperty('workspace');
      expect(response.body.settings).toHaveProperty('server');
      expect(response.body.settings).toHaveProperty('github');
      expect(response.body.settings).toHaveProperty('opencode');
      expect(response.body.settings).toHaveProperty('agent');
    });

    it('should return 500 when GET /api/settings handler throws', async () => {
      const failingApp = express();
      failingApp.use(express.json());
      failingApp.use((_req, res, next) => {
        const orig = res.json.bind(res);
        res.json = (body: unknown) => {
          if (typeof body === 'object' && body !== null && (body as any).settings) {
            throw new Error('get settings json throw');
          }
          return orig(body);
        };
        next();
      });
      failingApp.use('/api/settings', settingsRoutes);
      const response = await request(failingApp)
        .get('/api/settings')
        .expect(500);
      expect(response.body).toHaveProperty('error', 'Failed to get settings');
      expect(response.body).toHaveProperty('message', 'get settings json throw');
    });
  });

  describe('PUT /api/settings', () => {
    it('should update settings', async () => {
      const newSettings = {
        workspace: {
          path: '/new/workspace',
          snapshotsDir: '/new/snapshots',
        },
        server: {
          port: 9000,
          apiPort: 4000,
        },
      };

      const response = await request(app)
        .put('/api/settings')
        .send(newSettings)
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Settings updated successfully');
      expect(response.body).toHaveProperty('settings');
    });

    it('should return 500 when handler throws', async () => {
      const failingApp = express();
      failingApp.use(express.json());
      failingApp.use((_req, res, next) => {
        const orig = res.json.bind(res);
        res.json = (body: unknown) => {
          if (typeof body === 'object' && body !== null && (body as any).message === 'Settings updated successfully') {
            throw new Error('res.json throw');
          }
          return orig(body);
        };
        next();
      });
      failingApp.use('/api/settings', settingsRoutes);
      const response = await request(failingApp)
        .put('/api/settings')
        .send({ workspace: {} })
        .expect(500);
      expect(response.body).toHaveProperty('error', 'Failed to update settings');
      expect(response.body).toHaveProperty('message', 'res.json throw');
    });
  });

  describe('GET /api/settings/health', () => {
    it('should get system health', async () => {
      const response = await request(app)
        .get('/api/settings/health')
        .expect(200);

      expect(response.body).toHaveProperty('health');
      expect(response.body.health).toHaveProperty('status');
      expect(response.body.health).toHaveProperty('timestamp');
      expect(response.body.health).toHaveProperty('system');
      expect(response.body.health.system).toHaveProperty('nodeVersion');
      expect(response.body.health.system).toHaveProperty('uptime');
      expect(response.body.health.system).toHaveProperty('memory');
      expect(response.body.health).toHaveProperty('services');
      expect(['configured', 'not configured']).toContain(response.body.health.services.webhook);
    });

    it('should report webhook configured when githubWebhookSecret is set', async () => {
      mockWebhookSecret = 'secret-key';
      const response = await request(app)
        .get('/api/settings/health')
        .expect(200);
      expect(response.body.health.services.webhook).toBe('configured');
      mockWebhookSecret = undefined;
    });

    it('should report webhook not configured when githubWebhookSecret is unset', async () => {
      mockWebhookSecret = '';
      const response = await request(app)
        .get('/api/settings/health')
        .expect(200);
      expect(response.body.health.services.webhook).toBe('not configured');
      mockWebhookSecret = undefined;
    });

    it('should return 500 when handler throws', async () => {
      const failingApp = express();
      failingApp.use(express.json());
      failingApp.use((_req, res, next) => {
        const orig = res.json.bind(res);
        res.json = (body: unknown) => {
          if (typeof body === 'object' && body !== null && (body as any).health?.status === 'ok') {
            throw new Error('health json throw');
          }
          return orig(body);
        };
        next();
      });
      failingApp.use('/api/settings', settingsRoutes);
      const response = await request(failingApp)
        .get('/api/settings/health')
        .expect(500);
      expect(response.body).toHaveProperty('error', 'Failed to get system health');
      expect(response.body).toHaveProperty('message', 'health json throw');
    });
  });
});
