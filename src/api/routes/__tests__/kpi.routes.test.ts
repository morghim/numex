/**
 * Unit tests for KPI API routes
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import kpiRoutes from '../kpi.routes.js';
import { kpiDashboardService } from '../../../services/kpi-dashboard.service.js';

vi.mock('../../../services/kpi-dashboard.service.js', () => ({
  kpiDashboardService: {
    getDashboard: vi.fn(),
    snapshot: vi.fn(),
  },
}));

vi.mock('../../../middleware/auth.middleware.js', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.userId = 'test-user';
    req.user = { id: 'test-user', status: 'active' };
    next();
  },
}));

vi.mock('../../../config/index.js', () => ({
  config: { workspacePath: '/default/workspace' },
}));

describe('KPI Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/kpi', kpiRoutes);
    vi.clearAllMocks();
  });

  describe('GET /api/kpi/dashboard', () => {
    it('returns dashboard data with default days', async () => {
      const data = { tasks: [], summary: {} };
      vi.mocked(kpiDashboardService.getDashboard).mockResolvedValue(data);

      const res = await request(app).get('/api/kpi/dashboard').expect(200);

      expect(res.body).toEqual({ success: true, data });
      expect(kpiDashboardService.getDashboard).toHaveBeenCalledWith(
        '/default/workspace',
        30,
        undefined
      );
    });

    it('passes query params days and workspacePath', async () => {
      vi.mocked(kpiDashboardService.getDashboard).mockResolvedValue({});

      await request(app)
        .get('/api/kpi/dashboard')
        .query({ days: 7, workspacePath: '/wp', projectId: 'proj-1' })
        .expect(200);

      expect(kpiDashboardService.getDashboard).toHaveBeenCalledWith('/wp', 7, 'proj-1');
    });

    it('defaults days to 30 when invalid', async () => {
      vi.mocked(kpiDashboardService.getDashboard).mockResolvedValue({});

      await request(app)
        .get('/api/kpi/dashboard')
        .query({ days: 'not-a-number' })
        .expect(200);

      expect(kpiDashboardService.getDashboard).toHaveBeenCalledWith('/default/workspace', 30, undefined);
    });

    it('returns 500 on service error', async () => {
      vi.mocked(kpiDashboardService.getDashboard).mockRejectedValue(new Error('KPI error'));

      const res = await request(app).get('/api/kpi/dashboard').expect(500);

      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('KPI error');
    });
  });

  describe('POST /api/kpi/snapshot', () => {
    it('calls snapshot and returns success', async () => {
      vi.mocked(kpiDashboardService.snapshot).mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/kpi/snapshot')
        .send({ workspacePath: '/wp', days: 14 })
        .expect(200);

      expect(res.body).toEqual({ success: true, message: 'KPI snapshot saved' });
      expect(kpiDashboardService.snapshot).toHaveBeenCalledWith('/wp', 14, undefined);
    });

    it('defaults days to 30 when body.days is invalid', async () => {
      vi.mocked(kpiDashboardService.snapshot).mockResolvedValue(undefined);

      await request(app)
        .post('/api/kpi/snapshot')
        .send({ days: 'invalid' })
        .expect(200);

      expect(kpiDashboardService.snapshot).toHaveBeenCalledWith('/default/workspace', 30, undefined);
    });

    it('returns 500 on snapshot error', async () => {
      vi.mocked(kpiDashboardService.snapshot).mockRejectedValue(new Error('Snapshot failed'));

      const res = await request(app).post('/api/kpi/snapshot').send({}).expect(500);

      expect(res.body.success).toBe(false);
    });
  });
});
