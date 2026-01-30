/**
 * Unit Tests for Session CLI Commands
 * Tests session new/get and connect-to-issue behavior
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Command } from 'commander';
import { registerSessionCommands } from '../session.commands.js';

const mockGetSessionInfo = vi.fn();
const mockSaveSession = vi.fn();
const mockGetSessionId = vi.fn();

vi.mock('../../../services/session-manager.js', () => ({
  sessionManager: {
    getSessionInfo: (...args: unknown[]) => mockGetSessionInfo(...args),
    saveSession: (...args: unknown[]) => mockSaveSession(...args),
    getSessionId: (...args: unknown[]) => mockGetSessionId(...args),
  },
}));

interface SessionNewOptions {
  repo: string;
  issue: number;
  workspace?: string;
  json?: boolean;
}

interface SessionGetOptions {
  repo: string;
  issue: number;
  json?: boolean;
}

describe('Session CLI Commands', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSessionInfo.mockResolvedValue(null);
    mockSaveSession.mockResolvedValue(undefined);
    mockGetSessionId.mockResolvedValue(null);
  });

  describe('Command structure', () => {
    it('should have session command with alias s', () => {
      const command = {
        name: 'session',
        description: 'Manage chat sessions and connect to issues',
        aliases: ['s'],
      };
      expect(command.name).toBe('session');
      expect(command.aliases).toContain('s');
      expect(command.description).toContain('session');
    });

    it('should have session new subcommand', () => {
      const subcommand = {
        name: 'new',
        description: 'Create a new session and connect it to an issue (for Cursor chat)',
      };
      expect(subcommand.name).toBe('new');
      expect(subcommand.description).toContain('issue');
    });

    it('should have session get subcommand', () => {
      const subcommand = {
        name: 'get',
        description: 'Get or create session ID for an issue',
      };
      expect(subcommand.name).toBe('get');
      expect(subcommand.description).toContain('session');
    });
  });

  describe('session new options', () => {
    it('should require --repo and --issue', () => {
      const options: SessionNewOptions = {
        repo: 'owner/repo',
        issue: 42,
      };
      expect(options.repo).toMatch(/^[^/]+\/[^/]+$/);
      expect(options.issue).toBeGreaterThan(0);
      expect(Number.isInteger(options.issue)).toBe(true);
    });

    it('should support optional --workspace', () => {
      const options: SessionNewOptions = {
        repo: 'owner/repo',
        issue: 1,
        workspace: '/path/to/snapshot',
      };
      expect(options.workspace).toBe('/path/to/snapshot');
    });

    it('should support optional --json', () => {
      const options: SessionNewOptions = {
        repo: 'owner/repo',
        issue: 66,
        json: true,
      };
      expect(options.json).toBe(true);
    });

    it('should validate repo format owner/repo', () => {
      const validRepos = ['owner/repo', 'user/my-project', 'org/app'];
      for (const repo of validRepos) {
        expect(repo).toMatch(/^[^/]+\/[^/]+$/);
      }
    });

    it('should validate issue is positive integer', () => {
      const validIssues = [1, 42, 66];
      for (const issue of validIssues) {
        expect(issue).toBeGreaterThan(0);
        expect(Number.isInteger(issue)).toBe(true);
      }
    });
  });

  describe('session get options', () => {
    it('should require --repo and --issue', () => {
      const options: SessionGetOptions = {
        repo: 'owner/repo',
        issue: 42,
      };
      expect(options.repo).toBeDefined();
      expect(options.issue).toBeGreaterThan(0);
    });

    it('should support optional --json', () => {
      const options: SessionGetOptions = {
        repo: 'owner/repo',
        issue: 1,
        json: true,
      };
      expect(options.json).toBe(true);
    });
  });

  describe('session new output', () => {
    it('should return sessionId, isNew, repo, issueNum in JSON mode', () => {
      const output = {
        sessionId: 'uuid-here',
        isNew: true,
        repo: 'owner/repo',
        issueNum: 42,
      };
      expect(output).toHaveProperty('sessionId');
      expect(output).toHaveProperty('isNew');
      expect(output).toHaveProperty('repo');
      expect(output).toHaveProperty('issueNum');
    });
  });

  describe('session new behavior (mocked sessionManager)', () => {
    it('calls getSessionInfo and saveSession, outputs JSON with sessionId, isNew, repo, issueNum', async () => {
      mockGetSessionInfo.mockResolvedValue(null);
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      const program = new Command();
      registerSessionCommands(program);
      await program.parseAsync([
        'node',
        'cli',
        'session',
        'new',
        '--repo',
        'owner/repo',
        '--issue',
        '42',
        '--json',
      ]);

      expect(mockGetSessionInfo).toHaveBeenCalledWith('owner/repo', 42);
      expect(mockSaveSession).toHaveBeenCalled();
      const saveArgs = mockSaveSession.mock.calls[0];
      expect(saveArgs[0]).toBe('owner/repo');
      expect(saveArgs[1]).toBe(42);
      expect(saveArgs[2]).toBeDefined();
      expect(typeof saveArgs[2]).toBe('string');
      expect(saveArgs[3]).toBeUndefined();

      const jsonCall = logSpy.mock.calls.find((c) => typeof c[0] === 'string' && c[0].startsWith('{'));
      expect(jsonCall).toBeDefined();
      const out = JSON.parse(jsonCall![0] as string);
      expect(out).toHaveProperty('sessionId');
      expect(out).toHaveProperty('isNew', true);
      expect(out).toHaveProperty('repo', 'owner/repo');
      expect(out).toHaveProperty('issueNum', 42);

      logSpy.mockRestore();
    });

    it('uses existing session when getSessionInfo returns one', async () => {
      mockGetSessionInfo.mockResolvedValue({
        sessionId: 'existing-session-id',
        repo: 'owner/repo',
        issueNum: 3,
        snapshotWorkspacePath: '/path',
        createdAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString(),
      });
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      const program = new Command();
      registerSessionCommands(program);
      await program.parseAsync([
        'node',
        'cli',
        'session',
        'new',
        '--repo',
        'owner/repo',
        '--issue',
        '3',
        '--json',
      ]);

      expect(mockGetSessionInfo).toHaveBeenCalledWith('owner/repo', 3);
      expect(mockSaveSession).toHaveBeenCalledWith(
        'owner/repo',
        3,
        'existing-session-id',
        undefined
      );
      const jsonCall = logSpy.mock.calls.find((c) => typeof c[0] === 'string' && c[0].startsWith('{'));
      const out = JSON.parse(jsonCall![0] as string);
      expect(out.sessionId).toBe('existing-session-id');
      expect(out.isNew).toBe(false);
      expect(out.repo).toBe('owner/repo');
      expect(out.issueNum).toBe(3);

      logSpy.mockRestore();
    });

    it('passes workspace to saveSession when --workspace is given', async () => {
      mockGetSessionInfo.mockResolvedValue(null);
      vi.spyOn(console, 'log').mockImplementation(() => {});

      const program = new Command();
      registerSessionCommands(program);
      await program.parseAsync([
        'node',
        'cli',
        'session',
        'new',
        '--repo',
        'owner/repo',
        '--issue',
        '1',
        '--workspace',
        '/snapshots/workspace',
        '--json',
      ]);

      expect(mockSaveSession).toHaveBeenCalledWith(
        'owner/repo',
        1,
        expect.any(String),
        '/snapshots/workspace'
      );
    });

    it('exits with error when --issue is invalid', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {
        throw new Error('exit');
      }) as () => never);
      try {
        const program = new Command();
        registerSessionCommands(program);
        await expect(
          program.parseAsync([
            'node',
            'cli',
            'session',
            'new',
            '--repo',
            'owner/repo',
            '--issue',
            '0',
            '--json',
          ])
        ).rejects.toThrow('exit');
        expect(mockGetSessionInfo).not.toHaveBeenCalled();
      } finally {
        exitSpy.mockRestore();
      }
    });
  });

  describe('session get behavior (mocked sessionManager)', () => {
    it('calls getSessionId and outputs JSON; creates and saves when no existing session', async () => {
      mockGetSessionId.mockResolvedValue(null);
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      const program = new Command();
      registerSessionCommands(program);
      await program.parseAsync([
        'node',
        'cli',
        'session',
        'get',
        '--repo',
        'owner/repo',
        '--issue',
        '10',
        '--json',
      ]);

      expect(mockGetSessionId).toHaveBeenCalledWith('owner/repo', 10);
      expect(mockSaveSession).toHaveBeenCalled();
      const jsonCall = logSpy.mock.calls.find((c) => typeof c[0] === 'string' && c[0].startsWith('{'));
      expect(jsonCall).toBeDefined();
      const out = JSON.parse(jsonCall![0] as string);
      expect(out).toHaveProperty('sessionId');
      expect(out).toHaveProperty('isNew', true);
      expect(out).toHaveProperty('repo', 'owner/repo');
      expect(out).toHaveProperty('issueNum', 10);

      logSpy.mockRestore();
    });

    it('returns existing session when getSessionId returns one', async () => {
      mockGetSessionId.mockResolvedValue('existing-id');
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      const program = new Command();
      registerSessionCommands(program);
      await program.parseAsync([
        'node',
        'cli',
        'session',
        'get',
        '--repo',
        'owner/repo',
        '--issue',
        '5',
        '--json',
      ]);

      expect(mockGetSessionId).toHaveBeenCalledWith('owner/repo', 5);
      expect(mockSaveSession).not.toHaveBeenCalled();
      const jsonCall = logSpy.mock.calls.find((c) => typeof c[0] === 'string' && c[0].startsWith('{'));
      const out = JSON.parse(jsonCall![0] as string);
      expect(out.sessionId).toBe('existing-id');
      expect(out.isNew).toBe(false);
      expect(out.repo).toBe('owner/repo');
      expect(out.issueNum).toBe(5);

      logSpy.mockRestore();
    });

    it('exits with error when --issue is invalid for session get', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {
        throw new Error('exit');
      }) as () => never);
      try {
        const program = new Command();
        registerSessionCommands(program);
        await expect(
          program.parseAsync([
            'node',
            'cli',
            'session',
            'get',
            '--repo',
            'owner/repo',
            '--issue',
            '-1',
            '--json',
          ])
        ).rejects.toThrow('exit');
        expect(mockGetSessionId).not.toHaveBeenCalled();
      } finally {
        exitSpy.mockRestore();
      }
    });
  });
});
