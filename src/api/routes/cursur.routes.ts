/**
 * Cursur API Routes
 * List and create skills, rules, subagents; run migration.
 */

import { Router, Response } from 'express';
import path from 'path';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { config } from '../../config/index.js';
import { cursurService } from '../../services/cursur.service.js';

const router = Router();

function getWorkspacePath(req: { body?: { workspace?: string }; query?: { workspace?: string } }): string {
  const fromBody = req.body?.workspace;
  const fromQuery = req.query?.workspace;
  const raw = typeof fromBody === 'string' ? fromBody : typeof fromQuery === 'string' ? fromQuery : config.workspacePath;
  return path.resolve(raw);
}

/**
 * GET /api/cursur/skills
 * List skills in .cursur/skills and .cursur/skills-cursor
 */
router.get(
  '/skills',
  authenticate,
  auditLog('cursur_list_skills'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspacePath = getWorkspacePath(req);
      const skills = await cursurService.listSkills(workspacePath);
      res.json(skills);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: 'Failed to list skills', message: msg });
    }
  }
);

/**
 * GET /api/cursur/rules
 * List rules in .cursur/rules
 */
router.get(
  '/rules',
  authenticate,
  auditLog('cursur_list_rules'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspacePath = getWorkspacePath(req);
      const rules = await cursurService.listRules(workspacePath);
      res.json(rules);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: 'Failed to list rules', message: msg });
    }
  }
);

/**
 * GET /api/cursur/subagents
 * List subagents in .cursur/agents
 */
router.get(
  '/subagents',
  authenticate,
  auditLog('cursur_list_subagents'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspacePath = getWorkspacePath(req);
      const subagents = await cursurService.listSubagents(workspacePath);
      res.json(subagents);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: 'Failed to list subagents', message: msg });
    }
  }
);

/**
 * GET /api/cursur/commands
 * List slash commands in .cursur/commands
 */
router.get(
  '/commands',
  authenticate,
  auditLog('cursur_list_commands'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspacePath = getWorkspacePath(req);
      const commands = await cursurService.listCommands(workspacePath);
      res.json(commands);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: 'Failed to list commands', message: msg });
    }
  }
);

/**
 * POST /api/cursur/skills
 * Create a skill. Body: { name, description?, content?, tags?, when? }
 */
router.post(
  '/skills',
  authenticate,
  auditLog('cursur_create_skill'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { name, description, content, tags, when } = req.body ?? {};
      if (!name || typeof name !== 'string') {
        res.status(400).json({ error: 'Missing or invalid name' });
        return;
      }
      const workspacePath = getWorkspacePath(req);
      const created = await cursurService.createSkill(workspacePath, name, {
        description: typeof description === 'string' ? description : name,
        body: typeof content === 'string' ? content : undefined,
        tags: typeof tags === 'string' ? tags : undefined,
        when: typeof when === 'string' ? when : undefined,
      });
      res.status(201).json({ path: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: 'Failed to create skill', message: msg });
    }
  }
);

/**
 * POST /api/cursur/rules
 * Create a rule. Body: { name, description?, globs?, alwaysApply?, content?, priority?, disabled? }
 */
router.post(
  '/rules',
  authenticate,
  auditLog('cursur_create_rule'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { name, description, globs, alwaysApply, content, priority, disabled } = req.body ?? {};
      if (!name || typeof name !== 'string') {
        res.status(400).json({ error: 'Missing or invalid name' });
        return;
      }
      const workspacePath = getWorkspacePath(req);
      const priorityNum =
        typeof priority === 'number' && Number.isFinite(priority)
          ? priority
          : typeof priority === 'string' && /^-?\d+$/.test(priority)
            ? parseInt(priority, 10)
            : undefined;
      const created = await cursurService.createRule(workspacePath, name, {
        description: typeof description === 'string' ? description : name,
        globs: typeof globs === 'string' ? globs : undefined,
        alwaysApply: typeof alwaysApply === 'boolean' ? alwaysApply : undefined,
        body: typeof content === 'string' ? content : undefined,
        priority: priorityNum,
        disabled: disabled === true,
      });
      res.status(201).json({ path: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: 'Failed to create rule', message: msg });
    }
  }
);

/**
 * POST /api/cursur/subagents
 * Create a subagent. Body: { name, description?, content? }
 */
router.post(
  '/subagents',
  authenticate,
  auditLog('cursur_create_subagent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { name, description, content } = req.body ?? {};
      if (!name || typeof name !== 'string') {
        res.status(400).json({ error: 'Missing or invalid name' });
        return;
      }
      const workspacePath = getWorkspacePath(req);
      const created = await cursurService.createSubagent(workspacePath, name, {
        description: typeof description === 'string' ? description : name,
        body: typeof content === 'string' ? content : undefined,
      });
      res.status(201).json({ path: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: 'Failed to create subagent', message: msg });
    }
  }
);

/**
 * POST /api/cursur/commands
 * Create a slash command. Body: { name, description?, content? }
 */
router.post(
  '/commands',
  authenticate,
  auditLog('cursur_create_command'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { name, description, content } = req.body ?? {};
      if (!name || typeof name !== 'string') {
        res.status(400).json({ error: 'Missing or invalid name' });
        return;
      }
      const workspacePath = getWorkspacePath(req);
      const created = await cursurService.createCommand(workspacePath, name, {
        description: typeof description === 'string' ? description : name,
        body: typeof content === 'string' ? content : undefined,
      });
      res.status(201).json({ path: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: 'Failed to create command', message: msg });
    }
  }
);

/**
 * POST /api/cursur/migrate
 * Migrate rules and commands to skills. Body: { deleteOriginals?: boolean }
 */
router.post(
  '/migrate',
  authenticate,
  auditLog('cursur_migrate'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { deleteOriginals } = req.body ?? {};
      const workspacePath = getWorkspacePath(req);
      const result = await cursurService.migrateToSkills(workspacePath, {
        deleteOriginals: typeof deleteOriginals === 'boolean' ? deleteOriginals : false,
      });
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: 'Failed to migrate', message: msg });
    }
  }
);

export default router;
