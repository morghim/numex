/**
 * CLI command registration tests: workflow, sync, learning, metrics, kb, system, workspace, status.
 * Verifies each command group registers and exposes expected subcommands (smoke tests).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Command } from 'commander';

// Minimal mocks so register functions don't throw when building the command tree
vi.mock('../../../temporal/client.js', () => ({ createTemporalClient: vi.fn().mockResolvedValue({}) }));
vi.mock('../../../config/index.js', () => ({ config: { workspacePath: '/tmp', workspacesDir: '/workspaces' } }));
vi.mock('../../../config/temporal.config.js', () => ({ getTemporalConfig: vi.fn().mockReturnValue({}) }));
vi.mock('../../../container.js', () => ({ container: {} }));
vi.mock('../../../services/learning-loop.service.js', () => ({ learningLoopService: { getActiveAutoSkills: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../../services/kpi-dashboard.service.js', () => ({ kpiDashboardService: { getDashboard: vi.fn().mockResolvedValue({}) } }));
vi.mock('../../../services/agent.service.js', () => ({ agentService: { getAgents: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../../services/task.service.js', () => ({ taskService: {} }));
vi.mock('../../../services/session-manager.js', () => ({ sessionManager: { initialize: vi.fn(), loadSessions: vi.fn().mockResolvedValue({}) } }));
vi.mock('../../../services/github-cli.service.js', () => ({ githubCLI: {} }));
vi.mock('../../../services/project.service.js', () => ({ projectService: { getProjectByWorkspace: vi.fn().mockResolvedValue(null) } }));
vi.mock('../../utils/prompts.js', () => ({ selectProject: vi.fn().mockResolvedValue('/tmp') }));
vi.mock('../../webhook/utils/activity-wrappers.js', () => ({ getIssueDetailsForPrompt: vi.fn().mockResolvedValue({}) }));
vi.mock('../../../temporal/activities/create-issues-from-plan.activities.js', () => ({ createIssuesFromPlanActivity: vi.fn() }));
vi.mock('../../../services/discussion-runner.service.js', () => ({ runDiscussionForIssue: vi.fn() }));
vi.mock('../../../temporal/workflows/task-scheduler.workflow.js', () => ({ taskSchedulerWorkflow: {} }));
vi.mock('../../../temporal/workflows/planning.workflow.js', () => ({ planningWorkflow: {} }));

describe('CLI command registration (workflow, sync, learning, metrics, kb, system, workspace, status)', () => {
  let program: Command;

  beforeEach(async () => {
    program = new Command();
    program.name('test').version('1.0.0');
    const { registerWorkflowCommands } = await import('../workflow.commands.js');
    const { registerSyncCommands } = await import('../sync.commands.js');
    const { registerLearningCommands } = await import('../learning.commands.js');
    const { registerMetricsCommands } = await import('../metrics.commands.js');
    const { registerKBCommands } = await import('../kb.commands.js');
    const { registerSystemCommands } = await import('../system.commands.js');
    const { registerWorkspaceCommands } = await import('../workspace.commands.js');
    const { registerStatusCommands } = await import('../status.commands.js');

    registerWorkflowCommands(program);
    registerSyncCommands(program);
    registerLearningCommands(program);
    registerMetricsCommands(program);
    registerKBCommands(program);
    registerSystemCommands(program);
    registerWorkspaceCommands(program);
    registerStatusCommands(program);
  });

  function findCmd(name: string): Command | undefined {
    return program.commands.find((c) => c.name() === name);
  }

  it('registers workflow command with subcommands', () => {
    const cmd = findCmd('workflow');
    expect(cmd).toBeDefined();
    expect(cmd!.commands.length).toBeGreaterThan(0);
    const listCmd = cmd!.commands.find((c) => c.name() === 'list' || c.name() === 'ls');
    expect(listCmd).toBeDefined();
  });

  it('registers sync command', () => {
    const cmd = findCmd('sync');
    expect(cmd).toBeDefined();
    expect(cmd!.commands.length).toBeGreaterThanOrEqual(0);
  });

  it('registers learning command with subcommands', () => {
    const cmd = findCmd('learning');
    expect(cmd).toBeDefined();
    expect(cmd!.commands.length).toBeGreaterThan(0);
  });

  it('registers metrics command', () => {
    const cmd = findCmd('metrics');
    expect(cmd).toBeDefined();
  });

  it('registers kb command', () => {
    const cmd = findCmd('kb');
    expect(cmd).toBeDefined();
    expect(cmd!.commands.length).toBeGreaterThan(0);
  });

  it('registers system command', () => {
    const cmd = findCmd('system');
    expect(cmd).toBeDefined();
  });

  it('registers workspace command', () => {
    const cmd = findCmd('workspace');
    expect(cmd).toBeDefined();
  });

  it('registers status command with subcommands', () => {
    const cmd = findCmd('status');
    expect(cmd).toBeDefined();
    const agentsCmd = cmd!.commands.find((c) => c.name() === 'agents');
    expect(agentsCmd).toBeDefined();
  });
});
