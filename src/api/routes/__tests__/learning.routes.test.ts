/**
 * Unit tests for Learning API routes
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import learningRoutes from '../learning.routes.js';
import { learningLoopService } from '../../../services/learning-loop.service.js';

vi.mock('../../../services/learning-loop.service.js', () => ({
  learningLoopService: {
    getActiveAutoSkills: vi.fn(),
    getActiveAutoRules: vi.fn(),
    getTaskPatterns: vi.fn(),
    getPatternStats: vi.fn(),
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

describe('Learning Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/learning', learningRoutes);
    vi.clearAllMocks();
  });

  describe('GET /api/learning/skills', () => {
    it('returns skills from service', async () => {
      const skills = [{ id: 's1', name: 'Skill', effectiveness: 0.8 }];
      vi.mocked(learningLoopService.getActiveAutoSkills).mockResolvedValue(skills);

      const res = await request(app).get('/api/learning/skills').expect(200);

      expect(res.body).toEqual({ success: true, data: skills });
      expect(learningLoopService.getActiveAutoSkills).toHaveBeenCalledWith('/default/workspace');
    });

    it('uses query workspacePath when provided', async () => {
      vi.mocked(learningLoopService.getActiveAutoSkills).mockResolvedValue([]);

      await request(app)
        .get('/api/learning/skills')
        .query({ workspacePath: '/custom/path' })
        .expect(200);

      expect(learningLoopService.getActiveAutoSkills).toHaveBeenCalledWith('/custom/path');
    });

    it('returns 500 on service error', async () => {
      vi.mocked(learningLoopService.getActiveAutoSkills).mockRejectedValue(new Error('DB error'));

      const res = await request(app).get('/api/learning/skills').expect(500);

      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('DB error');
    });
  });

  describe('GET /api/learning/rules', () => {
    it('returns rules from service', async () => {
      const rules = [{ id: 'r1', name: 'Rule' }];
      vi.mocked(learningLoopService.getActiveAutoRules).mockResolvedValue(rules);

      const res = await request(app).get('/api/learning/rules').expect(200);

      expect(res.body).toEqual({ success: true, data: rules });
    });
  });

  describe('GET /api/learning/patterns', () => {
    it('returns patterns from service', async () => {
      const patterns = [{ pattern: 'p1' }];
      vi.mocked(learningLoopService.getTaskPatterns).mockResolvedValue(patterns);

      const res = await request(app).get('/api/learning/patterns').expect(200);

      expect(res.body).toEqual({ success: true, data: patterns });
    });
  });

  describe('GET /api/learning/stats', () => {
    it('returns stats from service', async () => {
      const stats = { total: 10 };
      vi.mocked(learningLoopService.getPatternStats).mockResolvedValue(stats);

      const res = await request(app).get('/api/learning/stats').expect(200);

      expect(res.body).toEqual({ success: true, data: stats });
    });
  });
});
