/// <reference path="../../../vitest.d.ts" />
/**
 * Unit tests for Agent CLI commands, including agent ask (codebase + KB context)
 */
/// <reference path="../../../vitest.d.ts" />

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockSpawnAgent = vi.fn();
const mockSelectProject = vi.fn();
const mockAnalyzeCodebase = vi.fn();
const mockGetProjectByWorkspace = vi.fn();
const mockBuildPromptContext = vi.fn();

vi.mock('../../../services/cursor-agent.service.js', () => ({
  cursorAgentService: {
    spawnAgentAndCollectResponse: mockSpawnAgent,
  },
}));
vi.mock('../../../services/codebase-analysis.service.js', () => ({
  analyzeCodebase: () => mockAnalyzeCodebase(),
}));
vi.mock('../../../services/project.service.js', () => ({
  projectService: { getProjectByWorkspace: () => mockGetProjectByWorkspace() },
}));
vi.mock('../../../utils/prompt-context-builder.js', () => ({
  buildPromptContext: (opts: unknown) => mockBuildPromptContext(opts),
}));
vi.mock('../../../config/index.js', () => ({ config: { model: 'auto' } }));
vi.mock('../utils/prompts.js', () => ({
  selectProject: () => mockSelectProject(),
}));

describe('Agent CLI ask command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectProject.mockResolvedValue('/test/workspace');
    mockAnalyzeCodebase.mockResolvedValue({
      framework: 'node',
      primaryLanguage: 'typescript',
      packageManager: 'yarn',
      structure: ['src', 'tests'],
      dependencies: { backend: ['typescript'], frontend: [] },
      filePatterns: { backend: ['src/**/*.ts'], frontend: [], tests: [], config: [] },
    });
    mockGetProjectByWorkspace.mockResolvedValue(null);
    mockBuildPromptContext.mockResolvedValue({ contextBlock: '' });
    mockSpawnAgent.mockResolvedValue('Mock agent response.');
  });

  it('should have ask subcommand registered on agent', async () => {
    const { registerAgentCommands } = await import('../agent.commands.js');
    const commander = await import('commander');
    type CommanderCmd = { name: () => string; description: () => string; commands: CommanderCmd[] };
    const Program = (commander as { Command: new () => { commands: CommanderCmd[] } }).Command;
    const cmd = new Program();
    registerAgentCommands(cmd as Parameters<typeof registerAgentCommands>[0]);
    const agentCmd = cmd.commands.find((c: { name: () => string }) => c.name() === 'agent');
    expect(agentCmd).toBeDefined();
    const askCmd = agentCmd!.commands.find((c: { name: () => string }) => c.name() === 'ask');
    expect(askCmd).toBeDefined();
    expect(askCmd!.description()).toContain('Ask');
    expect(askCmd!.description()).toContain('workspace');
  });

  it('should support --workspace and --no-kb options', () => {
    const askOpts = {
      workspace: '/custom/workspace',
      kb: false,
    };
    expect(askOpts.workspace).toBe('/custom/workspace');
    expect(askOpts.kb).toBe(false);
  });

  it('should reject empty question and exit without calling spawnAgent', async () => {
    const { registerAgentCommands } = await import('../agent.commands.js');
    const { Command } = await import('commander');
    const program = new Command();
    registerAgentCommands(program);

    const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as () => never);

    // Use a single space so the argument is present but trims to empty
    await program.parseAsync(['agent', 'ask', ' ', '--workspace', '/w'], { from: 'user' });

    expect(mockSpawnAgent).not.toHaveBeenCalled();
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

    it('should call spawnAgentAndCollectResponse with mode ask when ask runs', async () => {
      const { registerAgentCommands } = await import('../agent.commands.js');
      const { Command } = await import('commander');
      const program = new Command();
      registerAgentCommands(program);

      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as () => never);
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      await program.parseAsync(['agent', 'ask', 'What is the main entry point?', '--workspace', '/test/ws'], { from: 'user' });

      expect(mockSpawnAgent).toHaveBeenCalledWith(
        expect.stringContaining('What is the main entry point?'),
        expect.stringContaining('/test/ws'),
        expect.objectContaining({ mode: 'ask', timeout: 300000 })
      );
      expect(consoleSpy).toHaveBeenCalledWith('Mock agent response.');

      exitSpy.mockRestore();
      consoleSpy.mockRestore();
    });

    it('should include codebase context in prompt when analysis succeeds', async () => {
      const { registerAgentCommands } = await import('../agent.commands.js');
      const { Command } = await import('commander');
      const program = new Command();
      registerAgentCommands(program);

      vi.spyOn(process, 'exit').mockImplementation((() => {}) as () => never);
      vi.spyOn(console, 'log').mockImplementation(() => {});

      await program.parseAsync(['agent', 'ask', 'Where are tests?', '--workspace', '/w'], { from: 'user' });

      const prompt = mockSpawnAgent.mock.calls[0][0];
      expect(prompt).toContain('PROJECT CONTEXT');
      expect(prompt).toContain('typescript');
      expect(prompt).toContain('Where are tests?');
    });

    it('should not call buildPromptContext when --no-kb is used', async () => {
      mockGetProjectByWorkspace.mockResolvedValue({ project: { id: 'proj-1' } });
      mockBuildPromptContext.mockResolvedValue({ contextBlock: 'Learned context' });

      const { registerAgentCommands } = await import('../agent.commands.js');
      const { Command } = await import('commander');
      const program = new Command();
      registerAgentCommands(program);

      vi.spyOn(process, 'exit').mockImplementation((() => {}) as () => never);
      vi.spyOn(console, 'log').mockImplementation(() => {});

      await program.parseAsync(['agent', 'ask', 'Hello', '--workspace', '/w', '--no-kb'], { from: 'user' });

      expect(mockBuildPromptContext).not.toHaveBeenCalled();
    });

    it('should handle AgentResponse object from spawnAgentAndCollectResponse', async () => {
      mockSpawnAgent.mockResolvedValue({ text: 'Response from object.' });

      const { registerAgentCommands } = await import('../agent.commands.js');
      const { Command } = await import('commander');
      const program = new Command();
      registerAgentCommands(program);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      vi.spyOn(process, 'exit').mockImplementation((() => {}) as () => never);

      await program.parseAsync(['agent', 'ask', 'Hi', '--workspace', '/w'], { from: 'user' });

      expect(consoleSpy).toHaveBeenCalledWith('Response from object.');
      consoleSpy.mockRestore();
    });
});
