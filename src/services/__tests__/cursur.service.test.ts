/**
 * Unit Tests for Cursur Service
 * Tests list/create for skills, rules, subagents, commands, and migrate.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import {
  CursurService,
  cursurService,
  CreateSkillOptions,
  CreateRuleOptions,
  CreateSubagentOptions,
  CreateCommandOptions,
} from '../cursur.service.js';
import { createTestWorkspace, cleanupTestWorkspace } from '../../__tests__/helpers/test-db.js';

describe('Cursur Service', () => {
  let workspacePath: string;
  let service: CursurService;

  beforeEach(async () => {
    workspacePath = await createTestWorkspace('cursur-service-test');
    service = new CursurService();
  });

  afterEach(async () => {
    await cleanupTestWorkspace(workspacePath);
  });

  describe('getCursurRoot', () => {
    it('returns workspace/.cursur by default', () => {
      const root = service.getCursurRoot(workspacePath);
      expect(root).toBe(path.join(workspacePath, '.cursur'));
    });

    it('uses CURSUR_DIR when set', () => {
      const original = process.env.CURSUR_DIR;
      process.env.CURSUR_DIR = '.my-cursur';
      const root = service.getCursurRoot(workspacePath);
      expect(root).toBe(path.join(workspacePath, '.my-cursur'));
      process.env.CURSUR_DIR = original;
    });
  });

  describe('listSkills', () => {
    it('returns empty array when no skills exist', async () => {
      const skills = await service.listSkills(workspacePath);
      expect(skills).toEqual([]);
    });

    it('discovers skills in .cursur/skills and parses frontmatter', async () => {
      const skillDir = path.join(workspacePath, '.cursur', 'skills', 'my-skill');
      await fs.mkdir(skillDir, { recursive: true });
      await fs.writeFile(
        path.join(skillDir, 'SKILL.md'),
        `---
name: my-skill
description: A test skill
---
# My Skill
Body here.
`,
        'utf-8'
      );
      const skills = await service.listSkills(workspacePath);
      expect(skills).toHaveLength(1);
      expect(skills[0].name).toBe('my-skill');
      expect(skills[0].description).toBe('A test skill');
      expect(skills[0].path).toContain('SKILL.md');
    });

    it('discovers skills in .cursur/skills-cursor', async () => {
      const skillDir = path.join(workspacePath, '.cursur', 'skills-cursor', 'create-skill');
      await fs.mkdir(skillDir, { recursive: true });
      await fs.writeFile(
        path.join(skillDir, 'SKILL.md'),
        `---
name: create-skill
description: Create Agent Skills
---
# Create Skill
Content.
`,
        'utf-8'
      );
      const skills = await service.listSkills(workspacePath);
      expect(skills.length).toBeGreaterThanOrEqual(1);
      const found = skills.find((s) => s.name === 'create-skill');
      expect(found).toBeDefined();
      expect(found?.description).toBe('Create Agent Skills');
    });
  });

  describe('createSkill', () => {
    it('creates skill directory and SKILL.md with frontmatter and body', async () => {
      const options: CreateSkillOptions = {
        description: 'Review API routes',
        body: '# api-review\n\nReview APIs.\n',
      };
      const created = await service.createSkill(workspacePath, 'api-review', options);
      expect(created).toContain('.cursur');
      expect(created).toContain('skills');
      expect(created).toContain('api-review');
      expect(created.endsWith('SKILL.md')).toBe(true);
      const content = await fs.readFile(created, 'utf-8');
      expect(content).toContain('---');
      expect(content).toContain('name: api-review');
      expect(content).toContain('description: Review API routes');
      expect(content).toContain('# api-review');
      expect(content).toContain('Review APIs.');
    });

    it('uses template body when body not provided', async () => {
      const options: CreateSkillOptions = { description: 'A description' };
      const created = await service.createSkill(workspacePath, 'template-skill', options);
      const content = await fs.readFile(created, 'utf-8');
      expect(content).toContain('name: template-skill');
      expect(content).toContain('description: A description');
      expect(content).toContain('# template-skill');
      expect(content).toContain('Instructions');
    });

    it('writes tags and when in frontmatter when provided', async () => {
      const options: CreateSkillOptions = {
        description: 'API review skill',
        tags: 'api, review',
        when: 'Use when reviewing API changes',
      };
      const created = await service.createSkill(workspacePath, 'tagged-skill', options);
      const content = await fs.readFile(created, 'utf-8');
      expect(content).toContain('tags: api, review');
      expect(content).toContain('when: Use when reviewing API changes');
      const listed = await service.listSkills(workspacePath);
      const found = listed.find((s) => s.name === 'tagged-skill');
      expect(found?.tags).toBe('api, review');
      expect(found?.when).toBe('Use when reviewing API changes');
    });
  });

  describe('listRules', () => {
    it('returns empty array when no rules dir', async () => {
      const rules = await service.listRules(workspacePath);
      expect(rules).toEqual([]);
    });

    it('lists .mdc files and parses description', async () => {
      const rulesDir = path.join(workspacePath, '.cursur', 'rules');
      await fs.mkdir(rulesDir, { recursive: true });
      await fs.writeFile(
        path.join(rulesDir, 'typescript-standards.mdc'),
        `---
description: TypeScript conventions
globs: "**/*.ts"
alwaysApply: false
---
# TypeScript
Content.
`,
        'utf-8'
      );
      const rules = await service.listRules(workspacePath);
      expect(rules).toHaveLength(1);
      expect(rules[0].name).toBe('typescript-standards');
      expect(rules[0].description).toBe('TypeScript conventions');
    });
  });

  describe('createRule', () => {
    it('creates .cursur/rules/<name>.mdc with frontmatter and body', async () => {
      const options: CreateRuleOptions = {
        description: 'TypeScript standards',
        globs: '**/*.ts',
        alwaysApply: false,
        body: '# TypeScript\n\nUse strict mode.\n',
      };
      const created = await service.createRule(workspacePath, 'typescript-standards', options);
      expect(created).toContain('.cursur');
      expect(created).toContain('rules');
      expect(created.endsWith('typescript-standards.mdc')).toBe(true);
      const content = await fs.readFile(created, 'utf-8');
      expect(content).toContain('description: TypeScript standards');
      expect(content).toContain('globs: **/*.ts');
      expect(content).toContain('alwaysApply: false');
      expect(content).toContain('# TypeScript');
      expect(content).toContain('Use strict mode.');
    });

    it('creates rule without globs and alwaysApply when omitted', async () => {
      const options: CreateRuleOptions = { description: 'Core standards' };
      const created = await service.createRule(workspacePath, 'core', options);
      const content = await fs.readFile(created, 'utf-8');
      expect(content).toContain('description: Core standards');
      expect(content).not.toMatch(/globs:/);
      expect(content).not.toMatch(/alwaysApply:/);
    });

    it('writes priority and disabled in frontmatter when provided', async () => {
      const options: CreateRuleOptions = {
        description: 'High-priority rule',
        priority: 5,
        disabled: true,
      };
      const created = await service.createRule(workspacePath, 'priority-rule', options);
      const content = await fs.readFile(created, 'utf-8');
      expect(content).toContain('priority: 5');
      expect(content).toContain('disabled: true');
      const listed = await service.listRules(workspacePath);
      const found = listed.find((r) => r.name === 'priority-rule');
      expect(found?.priority).toBe(5);
      expect(found?.disabled).toBe(true);
    });
  });

  describe('listSubagents', () => {
    it('returns empty array when no agents dir', async () => {
      const agents = await service.listSubagents(workspacePath);
      expect(agents).toEqual([]);
    });

    it('lists .md files in agents and parses frontmatter', async () => {
      const agentsDir = path.join(workspacePath, '.cursur', 'agents');
      await fs.mkdir(agentsDir, { recursive: true });
      await fs.writeFile(
        path.join(agentsDir, 'code-reviewer.md'),
        `---
name: code-reviewer
description: Reviews code for quality
---
You are a code reviewer.
`,
        'utf-8'
      );
      const agents = await service.listSubagents(workspacePath);
      expect(agents).toHaveLength(1);
      expect(agents[0].name).toBe('code-reviewer');
      expect(agents[0].description).toBe('Reviews code for quality');
    });
  });

  describe('createSubagent', () => {
    it('creates .cursur/agents/<name>.md with frontmatter and body', async () => {
      const options: CreateSubagentOptions = {
        description: 'Expert code reviewer',
        body: 'You are a code reviewer. When invoked, review the code.\n',
      };
      const created = await service.createSubagent(workspacePath, 'code-reviewer', options);
      expect(created).toContain('.cursur');
      expect(created).toContain('agents');
      expect(created.endsWith('code-reviewer.md')).toBe(true);
      const content = await fs.readFile(created, 'utf-8');
      expect(content).toContain('name: code-reviewer');
      expect(content).toContain('description: Expert code reviewer');
      expect(content).toContain('You are a code reviewer');
    });
  });

  describe('listCommands', () => {
    it('returns empty array when no commands dir', async () => {
      const commands = await service.listCommands(workspacePath);
      expect(commands).toEqual([]);
    });

    it('lists .md files in commands with name from filename', async () => {
      const commandsDir = path.join(workspacePath, '.cursur', 'commands');
      await fs.mkdir(commandsDir, { recursive: true });
      await fs.writeFile(path.join(commandsDir, 'ui-ux-pro-max.md'), '# ui-ux\n\nContent.', 'utf-8');
      const commands = await service.listCommands(workspacePath);
      expect(commands).toHaveLength(1);
      expect(commands[0].name).toBe('ui-ux-pro-max');
      expect(commands[0].path).toContain('ui-ux-pro-max.md');
    });

    it('parses description from command frontmatter when present', async () => {
      const commandsDir = path.join(workspacePath, '.cursur', 'commands');
      await fs.mkdir(commandsDir, { recursive: true });
      await fs.writeFile(
        path.join(commandsDir, 'my-cmd.md'),
        '---\nname: my-cmd\ndescription: Runs my slash command\n---\n\n# My Cmd\nBody.',
        'utf-8'
      );
      const commands = await service.listCommands(workspacePath);
      const found = commands.find((c) => c.name === 'my-cmd');
      expect(found).toBeDefined();
      expect(found?.description).toBe('Runs my slash command');
    });
  });

  describe('createCommand', () => {
    it('creates .cursur/commands/<name>.md with frontmatter and body', async () => {
      const options: CreateCommandOptions = {
        description: 'Runs my slash command',
        body: '# my-command\n\nInstructions here.\n',
      };
      const created = await service.createCommand(workspacePath, 'my-command', options);
      expect(created).toContain('.cursur');
      expect(created).toContain('commands');
      expect(created.endsWith('my-command.md')).toBe(true);
      const content = await fs.readFile(created, 'utf-8');
      expect(content).toContain('name: my-command');
      expect(content).toContain('description: Runs my slash command');
      expect(content).toContain('# my-command');
      expect(content).toContain('Instructions here.');
      const listed = await service.listCommands(workspacePath);
      const found = listed.find((c) => c.name === 'my-command');
      expect(found?.description).toBe('Runs my slash command');
    });
  });

  describe('migrateToSkills', () => {
    it('migrates applied-intelligently rule to skill (no globs, no alwaysApply)', async () => {
      const rulesDir = path.join(workspacePath, '.cursur', 'rules');
      await fs.mkdir(rulesDir, { recursive: true });
      await fs.writeFile(
        path.join(rulesDir, 'my-rule.mdc'),
        `---
description: What this rule does
---
# Title
Body content here.
`,
        'utf-8'
      );
      const result = await service.migrateToSkills(workspacePath, { deleteOriginals: false });
      expect(result.migrated).toHaveLength(1);
      expect(result.migrated[0].type).toBe('rule');
      expect(result.migrated[0].from).toContain('my-rule.mdc');
      expect(result.migrated[0].to).toContain('skills');
      expect(result.migrated[0].to).toContain('my-rule');
      expect(result.migrated[0].to.endsWith('SKILL.md')).toBe(true);
      const skillPath = result.migrated[0].to;
      const content = await fs.readFile(skillPath, 'utf-8');
      expect(content).toContain('name: my-rule');
      expect(content).toContain('description: What this rule does');
      expect(content).toContain('# Title');
      expect(content).toContain('Body content here.');
      const ruleStillExists = await fs.stat(path.join(rulesDir, 'my-rule.mdc')).then(() => true).catch(() => false);
      expect(ruleStillExists).toBe(true);
    });

    it('does not migrate rule that has globs', async () => {
      const rulesDir = path.join(workspacePath, '.cursur', 'rules');
      await fs.mkdir(rulesDir, { recursive: true });
      await fs.writeFile(
        path.join(rulesDir, 'file-specific.mdc'),
        `---
description: TS only
globs: "**/*.ts"
---
# TS
Content.
`,
        'utf-8'
      );
      const result = await service.migrateToSkills(workspacePath);
      expect(result.migrated).toHaveLength(0);
    });

    it('migrates command to skill with disable-model-invocation', async () => {
      const commandsDir = path.join(workspacePath, '.cursur', 'commands');
      await fs.mkdir(commandsDir, { recursive: true });
      await fs.writeFile(
        path.join(commandsDir, 'commit.md'),
        '# Commit current work\n\nInstructions here.',
        'utf-8'
      );
      const result = await service.migrateToSkills(workspacePath, { deleteOriginals: false });
      expect(result.migrated).toHaveLength(1);
      expect(result.migrated[0].type).toBe('command');
      expect(result.migrated[0].to).toContain('commit');
      const content = await fs.readFile(result.migrated[0].to, 'utf-8');
      expect(content).toContain('name: commit');
      expect(content).toContain('disable-model-invocation: true');
      expect(content).toContain('# Commit current work');
      expect(content).toContain('Instructions here.');
    });

    it('deleteOriginals removes rule and command files after migrate', async () => {
      const rulesDir = path.join(workspacePath, '.cursur', 'rules');
      const commandsDir = path.join(workspacePath, '.cursur', 'commands');
      await fs.mkdir(rulesDir, { recursive: true });
      await fs.mkdir(commandsDir, { recursive: true });
      await fs.writeFile(
        path.join(rulesDir, 'del-rule.mdc'),
        '---\ndescription: To delete\n---\n# Body',
        'utf-8'
      );
      await fs.writeFile(
        path.join(commandsDir, 'del-cmd.md'),
        '# Del cmd\nBody',
        'utf-8'
      );
      const result = await service.migrateToSkills(workspacePath, { deleteOriginals: true });
      expect(result.migrated).toHaveLength(2);
      await expect(fs.stat(path.join(rulesDir, 'del-rule.mdc'))).rejects.toThrow();
      await expect(fs.stat(path.join(commandsDir, 'del-cmd.md'))).rejects.toThrow();
    });
  });

  describe('singleton cursurService', () => {
    it('exports cursurService instance', () => {
      expect(cursurService).toBeInstanceOf(CursurService);
      expect(cursurService.getCursurRoot('/tmp')).toBe(path.join('/tmp', '.cursur'));
    });
  });
});
