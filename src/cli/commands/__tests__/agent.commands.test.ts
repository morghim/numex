/**
 * Unit Tests for Agent CLI Commands
 * Includes agent ask (codebase + KB context) — Issue #86
 */
// @ts-nocheck — vitest types may be unavailable when tsc runs (e.g. main tsconfig excludes dev types)
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Command } from 'commander';
import { registerAgentCommands } from '../agent.commands.js';

const askMocks = {
  spawnAgentAndCollectResponse: vi.fn(),
  getProjectByWorkspace: vi.fn(),
  analyzeCodebase: vi.fn(),
  buildPromptContext: vi.fn(),
  selectProject: vi.fn(),
};

vi.mock('../../../services/cursor-agent.service.js', () => ({
  cursorAgentService: {
    spawnAgentAndCollectResponse: (
      prompt: string,
      workspacePath: string,
      options?: { mode?: string; timeout?: number; model?: string }
    ) => askMocks.spawnAgentAndCollectResponse(prompt, workspacePath, options),
  },
}));
vi.mock('../../../services/project.service.js', () => ({
  projectService: { getProjectByWorkspace: (path: string) => askMocks.getProjectByWorkspace(path) },
}));
vi.mock('../../../services/codebase-analysis.service.js', () => ({
  analyzeCodebase: (path: string) => askMocks.analyzeCodebase(path),
}));
vi.mock('../../../utils/prompt-context-builder.js', () => ({
  buildPromptContext: (opts: unknown) => askMocks.buildPromptContext(opts),
}));
vi.mock('../../utils/prompts.js', () => ({
  selectProject: () => askMocks.selectProject(),
  selectAgent: vi.fn(),
}));
vi.mock('../../../config/index.js', () => ({ config: { model: 'test-model' } }));

describe('Agent CLI Commands', () => {
  describe('Command structure', () => {
    it('should have agent command', () => {
      const program = new Command();
      registerAgentCommands(program);
      const agentCmd = program.commands.find((c) => c.name() === 'agent');
      expect(agentCmd).toBeDefined();
      expect(agentCmd?.description()).toContain('agent');
    });

    it('should have ask subcommand', () => {
      const program = new Command();
      registerAgentCommands(program);
      const agentCmd = program.commands.find((c) => c.name() === 'agent');
      const askCmd = agentCmd?.commands.find((c) => c.name() === 'ask');
      expect(askCmd).toBeDefined();
      expect(askCmd?.description()).toContain('Ask the agent');
      expect(askCmd?.description()).toContain('codebase');
      expect(askCmd?.aliases()).toContain('?');
    });
  });

  describe('Agent ask (Issue #86)', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      askMocks.selectProject.mockResolvedValue('/test/workspace');
      askMocks.analyzeCodebase.mockResolvedValue({
        framework: 'Node',
        primaryLanguage: 'TypeScript',
        packageManager: 'npm',
        structure: ['src'],
        filePatterns: { backend: ['*.ts'], frontend: [], tests: [], config: [] },
        dependencies: { backend: [], frontend: [] },
      });
      askMocks.getProjectByWorkspace.mockResolvedValue(null);
      askMocks.spawnAgentAndCollectResponse.mockResolvedValue('Mocked agent response.');
    });

    it('should require a question (exit when missing)', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never);
      const program = new Command();
      program.name('opencode-bridge');
      registerAgentCommands(program);
      await program.parseAsync(['opencode-bridge', 'agent', 'ask'], { from: 'user' });
      expect(exitSpy).toHaveBeenCalledWith(1);
      exitSpy.mockRestore();
    });

    it('should call analyzeCodebase and spawnAgentAndCollectResponse with question', async () => {
      const program = new Command();
      program.name('opencode-bridge');
      registerAgentCommands(program);
      await program.parseAsync(
        ['opencode-bridge', 'agent', 'ask', 'What is the main entry point?', '--workspace', '/my/ws'],
        { from: 'user' }
      );
      expect(askMocks.analyzeCodebase).toHaveBeenCalledWith('/my/ws');
      expect(askMocks.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        expect.stringContaining('What is the main entry point?'),
        '/my/ws',
        expect.objectContaining({ mode: 'ask', timeout: 300000, model: 'test-model' })
      );
    });

    it('should support --question option', async () => {
      const program = new Command();
      program.name('opencode-bridge');
      registerAgentCommands(program);
      await program.parseAsync(
        ['opencode-bridge', 'agent', 'ask', '--workspace', '/w', '--question', 'Where are tests?'],
        { from: 'user' }
      );
      expect(askMocks.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        expect.stringContaining('Where are tests?'),
        '/w',
        expect.any(Object)
      );
    });

    it('should not call buildPromptContext when --no-kb is set', async () => {
      askMocks.getProjectByWorkspace.mockResolvedValue({
        project: { githubRepo: 'owner/repo', name: 'Test' },
      });
      const program = new Command();
      program.name('opencode-bridge');
      registerAgentCommands(program);
      await program.parseAsync(
        ['opencode-bridge', 'agent', 'ask', 'Explain auth', '--workspace', '/proj', '--no-kb'],
        { from: 'user' }
      );
      expect(askMocks.buildPromptContext).not.toHaveBeenCalled();
      expect(askMocks.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        expect.not.stringContaining('LEARNED CONTEXT'),
        '/proj',
        expect.any(Object)
      );
    });

    it('should include KB context when project exists and --no-kb not set', async () => {
      askMocks.getProjectByWorkspace.mockResolvedValue({
        project: { githubRepo: 'owner/repo', name: 'Test' },
      });
      askMocks.buildPromptContext.mockResolvedValue({
        contextBlock: '=== LEARNED CONTEXT ===\nRules: ...\n=== END ===',
        rulesIncluded: 1,
        skillsIncluded: 0,
        knowledgeIncluded: 0,
      });
      const program = new Command();
      program.name('opencode-bridge');
      registerAgentCommands(program);
      await program.parseAsync(
        ['opencode-bridge', 'agent', 'ask', 'How do I run tests?', '--workspace', '/proj'],
        { from: 'user' }
      );
      expect(askMocks.buildPromptContext).toHaveBeenCalledWith(
        expect.objectContaining({
          workspacePath: '/proj',
          projectId: 'owner/repo',
          taskTitle: expect.any(String),
          taskDescription: 'How do I run tests?',
        })
      );
      expect(askMocks.spawnAgentAndCollectResponse).toHaveBeenCalledWith(
        expect.stringContaining('LEARNED CONTEXT'),
        '/proj',
        expect.any(Object)
      );
    });

    it('should handle AgentResponse object with text', async () => {
      askMocks.spawnAgentAndCollectResponse.mockResolvedValue({
        text: 'Answer from agent object.',
        mcpToolCalls: [],
      });
      const program = new Command();
      program.name('opencode-bridge');
      registerAgentCommands(program);
      await program.parseAsync(
        ['opencode-bridge', 'agent', 'ask', 'Hello', '--workspace', '/x'],
        { from: 'user' }
      );
      expect(askMocks.spawnAgentAndCollectResponse).toHaveBeenCalled();
    });
  });
});
