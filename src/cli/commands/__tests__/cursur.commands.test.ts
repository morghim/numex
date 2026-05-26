/**
 * Unit Tests for Cursur CLI Commands
 * Tests cursur list, skill create, rule create, subagent create, migrate.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Command } from 'commander';
import { registerCursurCommands } from '../cursur.commands.js';

const mockListSkills = vi.fn();
const mockListRules = vi.fn();
const mockListSubagents = vi.fn();
const mockListCommands = vi.fn();
const mockCreateSkill = vi.fn();
const mockCreateRule = vi.fn();
const mockCreateSubagent = vi.fn();
const mockCreateCommand = vi.fn();
const mockMigrateToSkills = vi.fn();
const mockAddRuleFromContent = vi.fn();

vi.mock('../../../services/cursur.service.js', () => ({
  cursurService: {
    listSkills: (...args: unknown[]) => mockListSkills(...args),
    listRules: (...args: unknown[]) => mockListRules(...args),
    listSubagents: (...args: unknown[]) => mockListSubagents(...args),
    listCommands: (...args: unknown[]) => mockListCommands(...args),
    createSkill: (...args: unknown[]) => mockCreateSkill(...args),
    createRule: (...args: unknown[]) => mockCreateRule(...args),
    addRuleFromContent: (...args: unknown[]) => mockAddRuleFromContent(...args),
    createSubagent: (...args: unknown[]) => mockCreateSubagent(...args),
    createCommand: (...args: unknown[]) => mockCreateCommand(...args),
    migrateToSkills: (...args: unknown[]) => mockMigrateToSkills(...args),
  },
}));

const mockFetchRemoteContent = vi.fn();
const mockParseRuleSummaryForPreview = vi.fn();
vi.mock('../../../services/remote-fetch.service.js', () => ({
  fetchRemoteContent: (...args: unknown[]) => mockFetchRemoteContent(...args),
  parseRuleSummaryForPreview: (...args: unknown[]) => mockParseRuleSummaryForPreview(...args),
}));

const mockShowPreviewSummary = vi.fn();
const mockConfirmApproval = vi.fn();
vi.mock('../../utils/approval.js', () => ({
  showPreviewSummary: (...args: unknown[]) => mockShowPreviewSummary(...args),
  confirmApproval: (...args: unknown[]) => mockConfirmApproval(...args),
  buildAddPreview: (name: string, sourceUrl: string, desc: string) =>
    `Name: ${name}\nSource: ${sourceUrl}\nDescription: ${desc}`,
}));

describe('Cursur CLI Commands', () => {
  let program: Command;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.name('test').version('1.0.0');
    registerCursurCommands(program);
    mockListSkills.mockResolvedValue([]);
    mockListRules.mockResolvedValue([]);
    mockListSubagents.mockResolvedValue([]);
    mockListCommands.mockResolvedValue([]);
    mockCreateSkill.mockResolvedValue('/tmp/.cursur/skills/foo/SKILL.md');
    mockCreateRule.mockResolvedValue('/tmp/.cursur/rules/foo.mdc');
    mockCreateSubagent.mockResolvedValue('/tmp/.cursur/agents/foo.md');
    mockCreateCommand.mockResolvedValue('/tmp/.cursur/commands/foo.md');
    mockMigrateToSkills.mockResolvedValue({ migrated: [] });
    mockAddRuleFromContent.mockResolvedValue('/tmp/.cursur/rules/added.mdc');
    mockFetchRemoteContent.mockResolvedValue({
      content: '---\ndescription: Test rule\n---\n# Body',
      inferredName: 'added',
      sourceUrl: 'https://example.com/rule.mdc',
    });
    mockParseRuleSummaryForPreview.mockReturnValue({ description: 'Test rule' });
    mockConfirmApproval.mockResolvedValue(true);
  });

  describe('Command structure', () => {
    it('should have cursur command with alias cursor', () => {
      const cmd = program.commands.find((c) => c.name() === 'cursur');
      expect(cmd).toBeDefined();
      expect(cmd?.aliases()).toContain('cursor');
      expect(cmd?.description()).toContain('Cursur');
    });

    it('should have list subcommand', () => {
      const cursur = program.commands.find((c) => c.name() === 'cursur');
      const listCmd = cursur?.commands.find((c) => c.name() === 'list');
      expect(listCmd).toBeDefined();
      expect(listCmd?.description()).toContain('List');
    });

    it('should have skill create, rule create, subagent create, migrate', () => {
      const cursur = program.commands.find((c) => c.name() === 'cursur');
      const names = cursur?.commands.map((c) => c.name()) ?? [];
      expect(names).toContain('list');
      expect(names).toContain('skill');
      expect(names).toContain('rule');
      expect(names).toContain('subagent');
      expect(names).toContain('command');
      expect(names).toContain('migrate');
    });
  });

  describe('cursur list', () => {
    it('should call listSkills, listRules, listSubagents, listCommands when no kind', async () => {
      await program.parseAsync(['node', 'test', 'cursur', 'list']);
      expect(mockListSkills).toHaveBeenCalled();
      expect(mockListRules).toHaveBeenCalled();
      expect(mockListSubagents).toHaveBeenCalled();
      expect(mockListCommands).toHaveBeenCalled();
    });

    it('should call only listSkills when kind is skills', async () => {
      await program.parseAsync(['node', 'test', 'cursur', 'list', 'skills']);
      expect(mockListSkills).toHaveBeenCalled();
      expect(mockListRules).not.toHaveBeenCalled();
      expect(mockListSubagents).not.toHaveBeenCalled();
      expect(mockListCommands).not.toHaveBeenCalled();
    });

    it('should pass workspace path to list functions', async () => {
      await program.parseAsync(['node', 'test', 'cursur', 'list']);
      expect(mockListSkills).toHaveBeenCalled();
      expect(mockListSkills.mock.calls[0][0]).toBeDefined();
      expect(typeof mockListSkills.mock.calls[0][0]).toBe('string');
    });
  });

  describe('cursur skill create', () => {
    it('should call createSkill with name and description', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      await program.parseAsync([
        'node',
        'test',
        'cursur',
        'skill',
        'create',
        'api-review',
        '--description',
        'Review API routes',
      ]);
      expect(mockCreateSkill).toHaveBeenCalledWith(
        expect.any(String),
        'api-review',
        expect.objectContaining({ description: 'Review API routes' })
      );
      exitSpy.mockRestore();
    });

    it('should pass --tags and --when to createSkill', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      await program.parseAsync([
        'node',
        'test',
        'cursur',
        'skill',
        'create',
        'my-skill',
        '--description',
        'A skill',
        '--tags',
        'a,b',
        '--when',
        'Use for X',
      ]);
      expect(mockCreateSkill).toHaveBeenCalledWith(
        expect.any(String),
        'my-skill',
        expect.objectContaining({
          description: 'A skill',
          tags: 'a,b',
          when: 'Use for X',
        })
      );
      exitSpy.mockRestore();
    });
  });

  describe('cursur rule create', () => {
    it('should call createRule with name and options', async () => {
      await program.parseAsync([
        'node',
        'test',
        'cursur',
        'rule',
        'create',
        'typescript-standards',
        '--description',
        'TS conventions',
        '--globs',
        '**/*.ts',
      ]);
      expect(mockCreateRule).toHaveBeenCalledWith(
        expect.any(String),
        'typescript-standards',
        expect.objectContaining({
          description: 'TS conventions',
          globs: '**/*.ts',
        })
      );
    });

    it('should pass --priority and --disabled to createRule', async () => {
      await program.parseAsync([
        'node',
        'test',
        'cursur',
        'rule',
        'create',
        'high-priority',
        '--description',
        'Important rule',
        '--priority',
        '5',
        '--disabled',
      ]);
      expect(mockCreateRule).toHaveBeenCalledWith(
        expect.any(String),
        'high-priority',
        expect.objectContaining({
          description: 'Important rule',
          priority: 5,
          disabled: true,
        })
      );
    });
  });

  describe('cursur rule add', () => {
    it('should call fetchRemoteContent and addRuleFromContent when --yes', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      await program.parseAsync([
        'node',
        'test',
        'cursur',
        'rule',
        'add',
        'https://example.com/rule.mdc',
        '--yes',
        '--workspace',
        '/tmp/rule-add-test',
      ]);
      expect(mockFetchRemoteContent).toHaveBeenCalledWith(
        'https://example.com/rule.mdc',
        expect.objectContaining({ defaultPath: 'rule.mdc' })
      );
      expect(mockConfirmApproval).toHaveBeenCalledWith(
        expect.objectContaining({ yes: true })
      );
      expect(mockAddRuleFromContent).toHaveBeenCalledWith(
        expect.any(String),
        '---\ndescription: Test rule\n---\n# Body',
        'added'
      );
      exitSpy.mockRestore();
    });
  });

  describe('cursur command create', () => {
    it('should call createCommand with name and description', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      await program.parseAsync([
        'node',
        'test',
        'cursur',
        'command',
        'create',
        'my-command',
        '--description',
        'Runs my slash command',
      ]);
      expect(mockCreateCommand).toHaveBeenCalledWith(
        expect.any(String),
        'my-command',
        expect.objectContaining({ description: 'Runs my slash command' })
      );
      exitSpy.mockRestore();
    });
  });

  describe('cursur subagent create', () => {
    it('should call createSubagent with name and description', async () => {
      await program.parseAsync([
        'node',
        'test',
        'cursur',
        'subagent',
        'create',
        'code-reviewer',
        '--description',
        'Reviews code',
      ]);
      expect(mockCreateSubagent).toHaveBeenCalledWith(
        expect.any(String),
        'code-reviewer',
        expect.objectContaining({ description: 'Reviews code' })
      );
    });
  });

  describe('cursur migrate', () => {
    it('should call migrateToSkills with workspace path', async () => {
      await program.parseAsync(['node', 'test', 'cursur', 'migrate']);
      expect(mockMigrateToSkills).toHaveBeenCalledWith(expect.any(String), expect.any(Object));
    });

    it('should pass deleteOriginals when --delete-originals', async () => {
      await program.parseAsync(['node', 'test', 'cursur', 'migrate', '--delete-originals']);
      expect(mockMigrateToSkills).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ deleteOriginals: true })
      );
    });
  });
});
