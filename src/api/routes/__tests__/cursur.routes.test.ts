/**
 * Unit Tests for Cursur API Routes
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import cursurRoutes from '../cursur.routes.js';

const mockListSkills = vi.fn();
const mockListRules = vi.fn();
const mockListSubagents = vi.fn();
const mockListCommands = vi.fn();
const mockCreateSkill = vi.fn();
const mockCreateRule = vi.fn();
const mockCreateSubagent = vi.fn();
const mockCreateCommand = vi.fn();
const mockMigrateToSkills = vi.fn();

vi.mock('../../../services/cursur.service.js', () => ({
  cursurService: {
    listSkills: (...args: unknown[]) => mockListSkills(...args),
    listRules: (...args: unknown[]) => mockListRules(...args),
    listSubagents: (...args: unknown[]) => mockListSubagents(...args),
    listCommands: (...args: unknown[]) => mockListCommands(...args),
    createSkill: (...args: unknown[]) => mockCreateSkill(...args),
    createRule: (...args: unknown[]) => mockCreateRule(...args),
    createSubagent: (...args: unknown[]) => mockCreateSubagent(...args),
    createCommand: (...args: unknown[]) => mockCreateCommand(...args),
    migrateToSkills: (...args: unknown[]) => mockMigrateToSkills(...args),
  },
}));

vi.mock('../../../middleware/auth.middleware.js', () => ({
  authenticate: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock('../../../middleware/security.middleware.js', () => ({
  auditLog: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

describe('Cursur Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    vi.clearAllMocks();
    mockListSkills.mockResolvedValue([]);
    mockListRules.mockResolvedValue([]);
    mockListSubagents.mockResolvedValue([]);
    mockListCommands.mockResolvedValue([]);
    mockCreateSkill.mockResolvedValue('/workspace/.cursur/skills/foo/SKILL.md');
    mockCreateRule.mockResolvedValue('/workspace/.cursur/rules/foo.mdc');
    mockCreateSubagent.mockResolvedValue('/workspace/.cursur/agents/foo.md');
    mockCreateCommand.mockResolvedValue('/workspace/.cursur/commands/foo.md');
    mockMigrateToSkills.mockResolvedValue({ migrated: [] });
    app = express();
    app.use(express.json());
    app.use('/api/cursur', cursurRoutes);
  });

  describe('GET /api/cursur/skills', () => {
    it('returns array of skills', async () => {
      mockListSkills.mockResolvedValue([{ name: 'api-review', path: '/x/skills/api-review/SKILL.md', description: 'Review APIs' }]);
      const res = await request(app).get('/api/cursur/skills').expect(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].name).toBe('api-review');
      expect(mockListSkills).toHaveBeenCalled();
    });

    it('uses workspace from query when provided', async () => {
      await request(app).get('/api/cursur/skills').query({ workspace: '/custom/workspace' }).expect(200);
      expect(mockListSkills).toHaveBeenCalledWith(expect.stringContaining('custom'));
    });

    it('returns 500 when listSkills throws', async () => {
      mockListSkills.mockRejectedValue(new Error('FS error'));
      const res = await request(app).get('/api/cursur/skills').expect(500);
      expect(res.body).toHaveProperty('error', 'Failed to list skills');
      expect(res.body).toHaveProperty('message', 'FS error');
    });

    it('returns 500 with string message when listSkills rejects with non-Error', async () => {
      mockListSkills.mockRejectedValue('plain string error');
      const res = await request(app).get('/api/cursur/skills').expect(500);
      expect(res.body).toHaveProperty('error', 'Failed to list skills');
      expect(res.body).toHaveProperty('message', 'plain string error');
    });
  });

  describe('GET /api/cursur/rules', () => {
    it('returns array of rules', async () => {
      const res = await request(app).get('/api/cursur/rules').expect(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(mockListRules).toHaveBeenCalled();
    });

    it('returns 500 when listRules throws with non-Error', async () => {
      mockListRules.mockRejectedValue({ code: 'ERR' });
      const res = await request(app).get('/api/cursur/rules').expect(500);
      expect(res.body).toHaveProperty('error', 'Failed to list rules');
      expect(res.body.message).toBe('[object Object]');
    });
  });

  describe('GET /api/cursur/subagents', () => {
    it('returns array of subagents', async () => {
      const res = await request(app).get('/api/cursur/subagents').expect(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(mockListSubagents).toHaveBeenCalled();
    });

    it('returns 500 when listSubagents rejects with non-Error', async () => {
      mockListSubagents.mockRejectedValue('subagents failed');
      const res = await request(app).get('/api/cursur/subagents').expect(500);
      expect(res.body).toHaveProperty('error', 'Failed to list subagents');
      expect(res.body).toHaveProperty('message', 'subagents failed');
    });
  });

  describe('GET /api/cursur/commands', () => {
    it('returns array of commands', async () => {
      const res = await request(app).get('/api/cursur/commands').expect(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(mockListCommands).toHaveBeenCalled();
    });

    it('returns 500 when listCommands throws', async () => {
      mockListCommands.mockRejectedValue(new Error('list commands error'));
      const res = await request(app).get('/api/cursur/commands').expect(500);
      expect(res.body).toHaveProperty('error', 'Failed to list commands');
      expect(res.body).toHaveProperty('message', 'list commands error');
    });
  });

  describe('POST /api/cursur/skills', () => {
    it('creates skill and returns 201 with path', async () => {
      const res = await request(app)
        .post('/api/cursur/skills')
        .send({ name: 'api-review', description: 'Review APIs' })
        .expect(201);
      expect(res.body).toHaveProperty('path');
      expect(mockCreateSkill).toHaveBeenCalledWith(
        expect.any(String),
        'api-review',
        expect.objectContaining({ description: 'Review APIs' })
      );
    });

    it('uses workspace from body when provided', async () => {
      await request(app)
        .post('/api/cursur/skills')
        .send({ name: 'body-ws-skill', workspace: '/body/workspace' })
        .expect(201);
      expect(mockCreateSkill).toHaveBeenCalledWith(
        expect.stringMatching(/body\/workspace/),
        'body-ws-skill',
        expect.any(Object)
      );
    });

    it('returns 500 when createSkill throws', async () => {
      mockCreateSkill.mockRejectedValue(new Error('Write failed'));
      const res = await request(app)
        .post('/api/cursur/skills')
        .send({ name: 'fail-skill' })
        .expect(500);
      expect(res.body.error).toBe('Failed to create skill');
      expect(res.body.message).toBe('Write failed');
    });

    it('returns 400 when name is missing', async () => {
      await request(app).post('/api/cursur/skills').send({ description: 'x' }).expect(400);
      expect(mockCreateSkill).not.toHaveBeenCalled();
    });

    it('passes tags and when in body to createSkill', async () => {
      await request(app)
        .post('/api/cursur/skills')
        .send({
          name: 'tagged-skill',
          description: 'A skill',
          tags: 'api, review',
          when: 'Use when reviewing APIs',
        })
        .expect(201);
      expect(mockCreateSkill).toHaveBeenCalledWith(
        expect.any(String),
        'tagged-skill',
        expect.objectContaining({
          description: 'A skill',
          tags: 'api, review',
          when: 'Use when reviewing APIs',
        })
      );
    });

    it('uses name as description when description is not a string', async () => {
      await request(app)
        .post('/api/cursur/skills')
        .send({ name: 'no-desc-skill', description: 123 })
        .expect(201);
      expect(mockCreateSkill).toHaveBeenCalledWith(
        expect.any(String),
        'no-desc-skill',
        expect.objectContaining({ description: 'no-desc-skill' })
      );
    });

    it('omits content when not a string', async () => {
      await request(app)
        .post('/api/cursur/skills')
        .send({ name: 'no-content', content: null })
        .expect(201);
      expect(mockCreateSkill).toHaveBeenCalledWith(
        expect.any(String),
        'no-content',
        expect.objectContaining({ body: undefined })
      );
    });
  });

  describe('POST /api/cursur/rules', () => {
    it('creates rule and returns 201 with path', async () => {
      const res = await request(app)
        .post('/api/cursur/rules')
        .send({ name: 'typescript-standards', description: 'TS conventions', globs: '**/*.ts' })
        .expect(201);
      expect(res.body).toHaveProperty('path');
      expect(mockCreateRule).toHaveBeenCalled();
    });

    it('returns 400 when name is missing', async () => {
      await request(app).post('/api/cursur/rules').send({ description: 'x' }).expect(400);
      expect(mockCreateRule).not.toHaveBeenCalled();
    });

    it('passes priority and disabled in body to createRule', async () => {
      await request(app)
        .post('/api/cursur/rules')
        .send({
          name: 'priority-rule',
          description: 'Important',
          priority: 5,
          disabled: true,
        })
        .expect(201);
      expect(mockCreateRule).toHaveBeenCalledWith(
        expect.any(String),
        'priority-rule',
        expect.objectContaining({
          description: 'Important',
          priority: 5,
          disabled: true,
        })
      );
    });

    it('accepts priority as string number', async () => {
      await request(app)
        .post('/api/cursur/rules')
        .send({ name: 'str-priority', priority: '10' })
        .expect(201);
      expect(mockCreateRule).toHaveBeenCalledWith(
        expect.any(String),
        'str-priority',
        expect.objectContaining({ priority: 10 })
      );
    });

    it('returns 500 when createRule throws', async () => {
      mockCreateRule.mockRejectedValue(new Error('create rule error'));
      const res = await request(app)
        .post('/api/cursur/rules')
        .send({ name: 'fail-rule' })
        .expect(500);
      expect(res.body).toHaveProperty('error', 'Failed to create rule');
      expect(res.body).toHaveProperty('message', 'create rule error');
    });
  });

  describe('POST /api/cursur/subagents', () => {
    it('creates subagent and returns 201 with path', async () => {
      const res = await request(app)
        .post('/api/cursur/subagents')
        .send({ name: 'code-reviewer', description: 'Reviews code' })
        .expect(201);
      expect(res.body).toHaveProperty('path');
      expect(mockCreateSubagent).toHaveBeenCalled();
    });

    it('returns 400 when name is missing', async () => {
      await request(app).post('/api/cursur/subagents').send({ description: 'x' }).expect(400);
      expect(mockCreateSubagent).not.toHaveBeenCalled();
    });

    it('returns 500 when createSubagent throws', async () => {
      mockCreateSubagent.mockRejectedValue(new Error('Create failed'));
      const res = await request(app)
        .post('/api/cursur/subagents')
        .send({ name: 'sub', workspacePath: '/wp' })
        .expect(500);
      expect(res.body).toHaveProperty('error', 'Failed to create subagent');
      expect(res.body).toHaveProperty('message', 'Create failed');
    });
  });

  describe('POST /api/cursur/commands', () => {
    it('creates command and returns 201 with path', async () => {
      const res = await request(app)
        .post('/api/cursur/commands')
        .send({ name: 'my-command', description: 'Runs my slash command' })
        .expect(201);
      expect(res.body).toHaveProperty('path');
      expect(mockCreateCommand).toHaveBeenCalledWith(
        expect.any(String),
        'my-command',
        expect.objectContaining({ description: 'Runs my slash command' })
      );
    });

    it('returns 400 when name is missing', async () => {
      await request(app).post('/api/cursur/commands').send({ description: 'x' }).expect(400);
      expect(mockCreateCommand).not.toHaveBeenCalled();
    });

    it('uses name as description when description is not a string', async () => {
      await request(app)
        .post('/api/cursur/commands')
        .send({ name: 'fallback-desc', description: 123 })
        .expect(201);
      expect(mockCreateCommand).toHaveBeenCalledWith(
        expect.any(String),
        'fallback-desc',
        expect.objectContaining({ description: 'fallback-desc', body: undefined })
      );
    });

    it('omits body when content is not a string', async () => {
      await request(app)
        .post('/api/cursur/commands')
        .send({ name: 'no-body', content: { x: 1 } })
        .expect(201);
      expect(mockCreateCommand).toHaveBeenCalledWith(
        expect.any(String),
        'no-body',
        expect.objectContaining({ description: 'no-body', body: undefined })
      );
    });

    it('returns 500 when createCommand throws', async () => {
      mockCreateCommand.mockRejectedValue(new Error('Command create failed'));
      const res = await request(app)
        .post('/api/cursur/commands')
        .send({ name: 'cmd', workspacePath: '/wp' })
        .expect(500);
      expect(res.body).toHaveProperty('error', 'Failed to create command');
      expect(res.body).toHaveProperty('message', 'Command create failed');
    });
  });

  describe('POST /api/cursur/migrate', () => {
    it('calls migrateToSkills with deleteOriginals true when body has deleteOriginals true', async () => {
      mockMigrateToSkills.mockResolvedValue({ migrated: [] });
      await request(app)
        .post('/api/cursur/migrate')
        .send({ deleteOriginals: true })
        .expect(200);
      expect(mockMigrateToSkills).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ deleteOriginals: true })
      );
    });

    it('runs migrate and returns result', async () => {
      mockMigrateToSkills.mockResolvedValue({ migrated: [{ type: 'rule', from: '/a.mdc', to: '/b/SKILL.md' }] });
      const res = await request(app).post('/api/cursur/migrate').send({ deleteOriginals: false }).expect(200);
      expect(res.body).toHaveProperty('migrated');
      expect(Array.isArray(res.body.migrated)).toBe(true);
      expect(mockMigrateToSkills).toHaveBeenCalledWith(expect.any(String), expect.any(Object));
    });

    it('passes deleteOriginals true when in body', async () => {
      mockMigrateToSkills.mockResolvedValue({ migrated: [] });
      await request(app).post('/api/cursur/migrate').send({ deleteOriginals: true }).expect(200);
      expect(mockMigrateToSkills).toHaveBeenCalledWith(expect.any(String), { deleteOriginals: true });
    });

    it('returns 500 when migrate throws', async () => {
      mockMigrateToSkills.mockRejectedValue(new Error('Migration failed'));
      const res = await request(app).post('/api/cursur/migrate').send({}).expect(500);
      expect(res.body.error).toBe('Failed to migrate');
    });

    it('returns 500 with string message when migrate rejects with non-Error', async () => {
      mockMigrateToSkills.mockRejectedValue('plain string failure');
      const res = await request(app).post('/api/cursur/migrate').send({}).expect(500);
      expect(res.body.error).toBe('Failed to migrate');
      expect(res.body.message).toBe('plain string failure');
    });

    it('uses deleteOriginals false when body value is not boolean', async () => {
      mockMigrateToSkills.mockResolvedValue({ migrated: [] });
      await request(app).post('/api/cursur/migrate').send({ deleteOriginals: 'true' }).expect(200);
      expect(mockMigrateToSkills).toHaveBeenCalledWith(expect.any(String), { deleteOriginals: false });
    });
  });
});
