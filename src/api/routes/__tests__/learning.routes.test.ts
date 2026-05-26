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
    updateAutoSkillStatus: vi.fn(),
    updateAutoRuleStatus: vi.fn(),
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

    it('uses workspacePath as projectId when projectId not in query', async () => {
      vi.mocked(learningLoopService.getActiveAutoRules).mockResolvedValue([]);

      await request(app)
        .get('/api/learning/rules')
        .query({ workspacePath: '/single-wp' })
        .expect(200);

      expect(learningLoopService.getActiveAutoRules).toHaveBeenCalledWith('/single-wp', '/single-wp');
    });

    it('passes projectId when provided in query', async () => {
      vi.mocked(learningLoopService.getActiveAutoRules).mockResolvedValue([]);

      await request(app)
        .get('/api/learning/rules')
        .query({ workspacePath: '/wp', projectId: 'proj-1' })
        .expect(200);

      expect(learningLoopService.getActiveAutoRules).toHaveBeenCalledWith('/wp', 'proj-1');
    });

    it('returns 500 on service error', async () => {
      vi.mocked(learningLoopService.getActiveAutoRules).mockRejectedValue(new Error('Rules error'));

      const res = await request(app).get('/api/learning/rules').expect(500);

      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/learning/patterns', () => {
    it('returns patterns from service', async () => {
      const patterns = [{ pattern: 'p1' }];
      vi.mocked(learningLoopService.getTaskPatterns).mockResolvedValue(patterns);

      const res = await request(app).get('/api/learning/patterns').expect(200);

      expect(res.body).toEqual({ success: true, data: patterns });
    });

    it('returns 500 on service error', async () => {
      vi.mocked(learningLoopService.getTaskPatterns).mockRejectedValue(new Error('Patterns error'));

      const res = await request(app).get('/api/learning/patterns').expect(500);

      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/learning/stats', () => {
    it('returns stats from service', async () => {
      const stats = { total: 10 };
      vi.mocked(learningLoopService.getPatternStats).mockResolvedValue(stats);

      const res = await request(app).get('/api/learning/stats').expect(200);

      expect(res.body).toEqual({ success: true, data: stats });
    });

    it('returns 500 on service error', async () => {
      vi.mocked(learningLoopService.getPatternStats).mockRejectedValue(new Error('Stats error'));

      const res = await request(app).get('/api/learning/stats').expect(500);

      expect(res.body.success).toBe(false);
    });
  });

  describe('PATCH /api/learning/skills/:id/status', () => {
    it('updates skill status and returns success', async () => {
      vi.mocked(learningLoopService.updateAutoSkillStatus).mockResolvedValue(undefined);

      const res = await request(app)
        .patch('/api/learning/skills/skill-1/status')
        .send({ status: 'active', workspacePath: '/wp' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain('active');
      expect(learningLoopService.updateAutoSkillStatus).toHaveBeenCalledWith('/wp', 'skill-1', 'active');
    });

    it('returns 400 for invalid status', async () => {
      const res = await request(app)
        .patch('/api/learning/skills/skill-1/status')
        .send({ status: 'invalid' })
        .expect(400);

      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('Invalid status');
      expect(learningLoopService.updateAutoSkillStatus).not.toHaveBeenCalled();
    });

    it('returns 500 on service error', async () => {
      vi.mocked(learningLoopService.updateAutoSkillStatus).mockRejectedValue(new Error('Update failed'));

      const res = await request(app)
        .patch('/api/learning/skills/s1/status')
        .send({ status: 'disabled' })
        .expect(500);

      expect(res.body.success).toBe(false);
    });
  });

  describe('PATCH /api/learning/rules/:id/status', () => {
    it('updates rule status and returns success', async () => {
      vi.mocked(learningLoopService.updateAutoRuleStatus).mockResolvedValue(undefined);

      const res = await request(app)
        .patch('/api/learning/rules/rule-1/status')
        .send({ status: 'archived', workspacePath: '/wp' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(learningLoopService.updateAutoRuleStatus).toHaveBeenCalledWith('/wp', 'rule-1', 'archived');
    });

    it('returns 400 for invalid status', async () => {
      const res = await request(app)
        .patch('/api/learning/rules/rule-1/status')
        .send({ status: 'invalid' })
        .expect(400);

      expect(res.body.success).toBe(false);
      expect(learningLoopService.updateAutoRuleStatus).not.toHaveBeenCalled();
    });

    it('accepts expired status for rules', async () => {
      vi.mocked(learningLoopService.updateAutoRuleStatus).mockResolvedValue(undefined);

      await request(app)
        .patch('/api/learning/rules/r1/status')
        .send({ status: 'expired' })
        .expect(200);

      expect(learningLoopService.updateAutoRuleStatus).toHaveBeenCalledWith('/default/workspace', 'r1', 'expired');
    });

    it('returns 500 when updateAutoRuleStatus throws', async () => {
      vi.mocked(learningLoopService.updateAutoRuleStatus).mockRejectedValue(new Error('Rule update failed'));

      const res = await request(app)
        .patch('/api/learning/rules/rule-1/status')
        .send({ status: 'disabled' })
        .expect(500);

      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('Rule update failed');
    });
  });
});
