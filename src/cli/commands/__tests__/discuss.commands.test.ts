/**
 * Unit Tests for Discuss CLI Commands
 * Tests command registration, argument parsing, and flag defaults.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Command } from 'commander';
import inquirer from 'inquirer';
import { registerDiscussCommands } from '../discuss.commands.js';

vi.mock('../../../services/discuss.service.js', () => ({
  runExpertDiscussion: vi.fn().mockResolvedValue({ summary: 'Expert answer', discussionUrl: 'https://github.com/o/r/discussions/1' }),
  runAgentDebate: vi.fn().mockResolvedValue({
    discussionUrl: 'https://github.com/o/r/discussions/2',
    votes: [{ model: 'm1', choice: 'A', reason: 'good' }],
    winner: 'A',
    summaryMarkdown: '## Vote Results',
  }),
}));

const mockSpawnAgentAndCollectResponse = vi.fn().mockResolvedValue('');

vi.mock('../../../container.js', () => ({
  container: {
    projectService: {
      getProjectByWorkspace: vi.fn().mockResolvedValue({ project: { githubRepo: 'owner/repo' } }),
    },
    agentProcess: {
      spawnAgentAndCollectResponse: mockSpawnAgentAndCollectResponse,
    },
  },
}));

vi.mock('../../../config/index.js', () => ({
  config: {
    model: 'auto',
    discuss: { modelPool: ['m1', 'm2'], maxModels: 3, maxReplies: 5, githubCategory: 'General' },
  },
}));

vi.mock('inquirer', () => ({
  default: { prompt: vi.fn() },
}));

vi.mock('../../utils/prompts.js', () => ({
  selectProject: vi.fn().mockResolvedValue('/tmp/workspace'),
}));

vi.mock('../../utils/output.js', () => ({
  formatError: vi.fn(),
  formatInfo: vi.fn(),
  formatSection: vi.fn(),
  formatSuccess: vi.fn(),
}));

describe('Discuss CLI Commands', () => {
  let program: Command;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSpawnAgentAndCollectResponse.mockResolvedValue('');
    vi.mocked(inquirer.prompt).mockImplementation((questions: Array<{ name?: string }>) =>
      Promise.resolve(
        questions?.[0]?.name === 'addToIssue' ? { addToIssue: false } : { answer: 'skip' },
      ) as ReturnType<typeof inquirer.prompt>,
    );
    program = new Command();
    program.name('test').version('1.0.0');
    program.exitOverride();
    registerDiscussCommands(program);
  });

  describe('Command structure', () => {
    it('should register discuss as a top-level command', () => {
      const cmd = program.commands.find((c) => c.name() === 'discuss');
      expect(cmd).toBeDefined();
    });

    it('should have required topic argument', () => {
      const cmd = program.commands.find((c) => c.name() === 'discuss')!;
      const args = cmd.registeredArguments || [];
      expect(args.length).toBeGreaterThanOrEqual(1);
      expect(args[0].name()).toBe('topic');
      expect(args[0].required).toBe(true);
    });

    it('should have --agent option', () => {
      const cmd = program.commands.find((c) => c.name() === 'discuss')!;
      const opt = cmd.options.find((o) => o.long === '--agent');
      expect(opt).toBeDefined();
    });

    it('should have --models option', () => {
      const cmd = program.commands.find((c) => c.name() === 'discuss')!;
      const opt = cmd.options.find((o) => o.long === '--models');
      expect(opt).toBeDefined();
    });

    it('should have --max-replies option', () => {
      const cmd = program.commands.find((c) => c.name() === 'discuss')!;
      const opt = cmd.options.find((o) => o.long === '--max-replies');
      expect(opt).toBeDefined();
    });

    it('should have --workspace option', () => {
      const cmd = program.commands.find((c) => c.name() === 'discuss')!;
      const opt = cmd.options.find((o) => o.long === '--workspace');
      expect(opt).toBeDefined();
    });

    it('should have --repo option', () => {
      const cmd = program.commands.find((c) => c.name() === 'discuss')!;
      const opt = cmd.options.find((o) => o.long === '--repo');
      expect(opt).toBeDefined();
    });

    it('should have --no-post option', () => {
      const cmd = program.commands.find((c) => c.name() === 'discuss')!;
      const opt = cmd.options.find((o) => o.long === '--no-post');
      expect(opt).toBeDefined();
    });

    it('should have --model-pool option', () => {
      const cmd = program.commands.find((c) => c.name() === 'discuss')!;
      const opt = cmd.options.find((o) => o.long === '--model-pool');
      expect(opt).toBeDefined();
    });
  });

  describe('Error handling', () => {
    it('should fail when no topic argument is provided', async () => {
      await expect(program.parseAsync(['node', 'test', 'discuss'], { from: 'user' })).rejects.toThrow();
    });
  });

  describe('Add to issue prompt', () => {
    it('when user declines add-to-issue, does not call agent', async () => {
      vi.mocked(inquirer.prompt).mockImplementation((questions: Array<{ name?: string }>) =>
        Promise.resolve(
          questions?.[0]?.name === 'addToIssue' ? { addToIssue: false } : { answer: 'skip' },
        ) as ReturnType<typeof inquirer.prompt>,
      );
      await program.parseAsync(
        ['discuss', 'My topic', '--repo', 'owner/repo', '--workspace', '/tmp/ws'],
        { from: 'user' },
      );
      expect(mockSpawnAgentAndCollectResponse).not.toHaveBeenCalled();
    });

    it('when user confirms add-to-issue in expert mode, calls agent with repo and details', async () => {
      vi.mocked(inquirer.prompt).mockImplementation((questions: Array<{ name?: string }>) =>
        Promise.resolve(
          questions?.[0]?.name === 'addToIssue' ? { addToIssue: true } : { answer: 'skip' },
        ) as ReturnType<typeof inquirer.prompt>,
      );
      await program.parseAsync(
        ['discuss', 'My topic', '--repo', 'owner/repo', '--workspace', '/tmp/ws'],
        { from: 'user' },
      );
      expect(mockSpawnAgentAndCollectResponse).toHaveBeenCalledTimes(1);
      const [prompt] = mockSpawnAgentAndCollectResponse.mock.calls[0];
      expect(prompt).toContain('owner/repo');
      expect(prompt).toContain('My topic');
      expect(prompt).toContain('Expert answer');
      expect(prompt).toContain('Expert summary');
    });

    it('when user confirms add-to-issue in agent debate mode, calls agent with repo and vote results', async () => {
      vi.mocked(inquirer.prompt).mockImplementation((questions: Array<{ name?: string }>) =>
        Promise.resolve(
          questions?.[0]?.name === 'addToIssue' ? { addToIssue: true } : { answer: 'skip' },
        ) as ReturnType<typeof inquirer.prompt>,
      );
      await program.parseAsync(
        [
          'discuss',
          'Debate topic',
          '--repo',
          'owner/repo',
          '--workspace',
          '/tmp/ws',
          '--agent',
        ],
        { from: 'user' },
      );
      expect(mockSpawnAgentAndCollectResponse).toHaveBeenCalledTimes(1);
      const [prompt] = mockSpawnAgentAndCollectResponse.mock.calls[0];
      expect(prompt).toContain('owner/repo');
      expect(prompt).toContain('Debate topic');
      expect(prompt).toContain('## Vote Results');
      expect(prompt).toContain('Vote results');
    });
  });
});
