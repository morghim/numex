/**
 * Learning Routes
 * API endpoints for the learning loop system:
 * auto-generated skills, auto-generated rules, and task patterns.
 */

import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { learningLoopService } from '../../services/learning-loop.service.js';
import { config } from '../../config/index.js';

const router = Router();

/**
 * GET /api/learning/skills
 * List auto-generated skills with effectiveness scores.
 */
router.get(
  '/skills',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspacePath = (req.query.workspacePath as string) || config.workspacePath;
      const skills = await learningLoopService.getActiveAutoSkills(workspacePath);
      res.json({ success: true, data: skills });
    } catch (error: unknown) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
);

/**
 * GET /api/learning/rules
 * List auto-generated rules.
 */
router.get(
  '/rules',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspacePath = (req.query.workspacePath as string) || config.workspacePath;
      const projectId = (req.query.projectId as string) || workspacePath;
      const rules = await learningLoopService.getActiveAutoRules(workspacePath, projectId);
      res.json({ success: true, data: rules });
    } catch (error: unknown) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
);

/**
 * GET /api/learning/patterns
 * List detected task patterns.
 */
router.get(
  '/patterns',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspacePath = (req.query.workspacePath as string) || config.workspacePath;
      const patterns = await learningLoopService.getTaskPatterns(workspacePath);
      res.json({ success: true, data: patterns });
    } catch (error: unknown) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
);

/**
 * GET /api/learning/stats
 * Get learning loop summary statistics.
 */
router.get(
  '/stats',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspacePath = (req.query.workspacePath as string) || config.workspacePath;
      const stats = await learningLoopService.getPatternStats(workspacePath);
      res.json({ success: true, data: stats });
    } catch (error: unknown) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
);

/**
 * PATCH /api/learning/skills/:id/status
 * Manually activate, disable, or archive an auto-skill.
 */
router.patch(
  '/skills/:id/status',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = req.params?.id as string;
      const { status } = req.body;
      if (!['draft', 'active', 'disabled', 'archived'].includes(status)) {
        res.status(400).json({ success: false, error: 'Invalid status. Must be: draft, active, disabled, or archived' });
        return;
      }
      const workspacePath = (req.body.workspacePath as string) || String(config.workspacePath);
      await learningLoopService.updateAutoSkillStatus(workspacePath, id, status);
      res.json({ success: true, message: `Skill ${id} status updated to ${status}` });
    } catch (error: unknown) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
);

/**
 * PATCH /api/learning/rules/:id/status
 * Manually activate or disable an auto-rule.
 */
router.patch(
  '/rules/:id/status',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = req.params?.id as string;
      const { status } = req.body;
      if (!['draft', 'active', 'disabled', 'archived', 'expired'].includes(status)) {
        res.status(400).json({ success: false, error: 'Invalid status. Must be: draft, active, disabled, archived, or expired' });
        return;
      }
      const workspacePath = (req.body.workspacePath as string) || String(config.workspacePath);
      await learningLoopService.updateAutoRuleStatus(workspacePath, id, status);
      res.json({ success: true, message: `Rule ${id} status updated to ${status}` });
    } catch (error: unknown) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
);

export default router;
