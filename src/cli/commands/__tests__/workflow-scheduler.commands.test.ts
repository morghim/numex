/**
 * Tests for workflow scheduler:start and scheduler:stop CLI commands.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Command } from 'commander';

const mockWorkflowStart = vi.fn();
const mockCancel = vi.fn();
const mockGetHandle = vi.fn();

vi.mock('../../../temporal/client.js', () => ({
  createTemporalClient: vi.fn().mockResolvedValue({
    workflow: {
      start: mockWorkflowStart,
      getHandle: mockGetHandle,
    },
  }),
}));

vi.mock('../../../config/index.js', () => ({ config: { workspacePath: '/tmp', workspacesDir: '/workspaces' } }));
vi.mock('../../../config/temporal.config.js', () => ({
  getTemporalConfig: vi.fn().mockReturnValue({ taskQueue: 'opencode-tasks' }),
}));
vi.mock('../../../container.js', () => ({ container: {} }));
vi.mock('../../webhook/utils/activity-wrappers.js', () => ({ getIssueDetailsForPrompt: vi.fn().mockResolvedValue({}) }));
vi.mock('../../../temporal/activities/create-issues-from-plan.activities.js', () => ({ createIssuesFromPlanActivity: vi.fn() }));
vi.mock('../../../services/discussion-runner.service.js', () => ({ runDiscussionForIssue: vi.fn() }));
vi.mock('../../../temporal/workflows/task-scheduler.workflow.js', () => ({ taskSchedulerWorkflow: vi.fn() }));
vi.mock('../../../temporal/workflows/planning.workflow.js', () => ({ planningWorkflow: vi.fn() }));

const mockSelectProject = vi.fn();
const mockListAllWorkspacePaths = vi.fn();

vi.mock('../../utils/prompts.js', () => ({
  selectProject: (...args: unknown[]) => mockSelectProject(...args),
  listAllWorkspacePaths: (...args: unknown[]) => mockListAllWorkspacePaths(...args),
}));

describe('workflow scheduler commands', () => {
  let program: Command;
  let exitCode: number | null = null;

  beforeEach(async () => {
    vi.clearAllMocks();
    exitCode = null;
    const exit = process.exit;
    vi.spyOn(process, 'exit').mockImplementation((code?: number) => {
      exitCode = code ?? 0;
      return undefined as never;
    });

    mockWorkflowStart.mockResolvedValue({ workflowId: 'task-scheduler-123' });
    mockGetHandle.mockReturnValue({ cancel: mockCancel });
    mockCancel.mockResolvedValue(undefined);
    mockSelectProject.mockResolvedValue('/tmp/workspace');
    mockListAllWorkspacePaths.mockResolvedValue(['/workspaces/proj-a', '/workspaces/proj-b']);

    program = new Command();
    program.name('test').version('1.0.0');
    const { registerWorkflowCommands } = await import('../workflow.commands.js');
    registerWorkflowCommands(program);
  });

  function findWorkflowCmd(): Command | undefined {
    return program.commands.find((c) => c.name() === 'workflow');
  }

  function findSchedulerStartCmd(): Command | undefined {
    const wf = findWorkflowCmd();
    return wf?.commands.find((c) => c.name() === 'scheduler:start' || c.name() === 'schedule:start');
  }

  function findSchedulerStopCmd(): Command | undefined {
    const wf = findWorkflowCmd();
    return wf?.commands.find((c) => c.name() === 'scheduler:stop' || c.name() === 'schedule:stop');
  }

  describe('registration', () => {
    it('registers scheduler:start under workflow', () => {
      const cmd = findSchedulerStartCmd();
      expect(cmd).toBeDefined();
      expect(cmd!.name()).toBe('scheduler:start');
    });

    it('registers scheduler:stop under workflow', () => {
      const cmd = findSchedulerStopCmd();
      expect(cmd).toBeDefined();
      expect(cmd!.name()).toBe('scheduler:stop');
    });

    it('scheduler:start has --workspace, --all, --poll-interval, --max-concurrent options', () => {
      const cmd = findSchedulerStartCmd();
      expect(cmd).toBeDefined();
      const opts = cmd!.options.map((o) => o.long);
      expect(opts).toContain('--workspace');
      expect(opts).toContain('--all');
      expect(opts).toContain('--poll-interval');
      expect(opts).toContain('--max-concurrent');
    });
  });

  describe('scheduler:start', () => {
    it('starts one workflow when --workspace is provided', async () => {
      await program.parseAsync(['node', 'test', 'workflow', 'scheduler:start', '--workspace', '/my/workspace']);

      expect(mockSelectProject).not.toHaveBeenCalled();
      expect(mockListAllWorkspacePaths).not.toHaveBeenCalled();
      expect(mockWorkflowStart).toHaveBeenCalledTimes(1);
      expect(mockWorkflowStart).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          taskQueue: 'opencode-tasks',
          workflowId: expect.stringMatching(/^task-scheduler-\d+$/),
          args: [
            {
              workspacePath: '/my/workspace',
              pollIntervalSeconds: 30,
              maxConcurrentTasks: 5,
              enabled: true,
            },
          ],
        })
      );
      expect(exitCode).toBeNull();
    });

    it('starts one workflow when no --workspace and selectProject returns a path', async () => {
      await program.parseAsync(['node', 'test', 'workflow', 'scheduler:start']);

      expect(mockSelectProject).toHaveBeenCalledTimes(1);
      expect(mockListAllWorkspacePaths).not.toHaveBeenCalled();
      expect(mockWorkflowStart).toHaveBeenCalledTimes(1);
      expect(mockWorkflowStart).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          taskQueue: 'opencode-tasks',
          workflowId: expect.stringMatching(/^task-scheduler-\d+$/),
          args: [expect.objectContaining({ workspacePath: '/tmp/workspace' })],
        })
      );
      expect(exitCode).toBeNull();
    });

    it('uses --all and starts one workflow per workspace from listAllWorkspacePaths', async () => {
      mockListAllWorkspacePaths.mockResolvedValue(['/workspaces/a', '/workspaces/b']);
      mockWorkflowStart
        .mockResolvedValueOnce({ workflowId: 'task-scheduler-1-a' })
        .mockResolvedValueOnce({ workflowId: 'task-scheduler-2-b' });

      await program.parseAsync(['node', 'test', 'workflow', 'scheduler:start', '--all']);

      expect(mockListAllWorkspacePaths).toHaveBeenCalledTimes(1);
      expect(mockSelectProject).not.toHaveBeenCalled();
      expect(mockWorkflowStart).toHaveBeenCalledTimes(2);
      expect(mockWorkflowStart).toHaveBeenNthCalledWith(
        1,
        expect.anything(),
        expect.objectContaining({
          taskQueue: 'opencode-tasks',
          workflowId: expect.stringMatching(/^task-scheduler-\d+-0-a$/),
          args: [
            {
              workspacePath: '/workspaces/a',
              pollIntervalSeconds: 30,
              maxConcurrentTasks: 5,
              enabled: true,
            },
          ],
        })
      );
      expect(mockWorkflowStart).toHaveBeenNthCalledWith(
        2,
        expect.anything(),
        expect.objectContaining({
          workflowId: expect.stringMatching(/^task-scheduler-\d+-1-b$/),
          args: [expect.objectContaining({ workspacePath: '/workspaces/b' })],
        })
      );
      expect(exitCode).toBeNull();
    });

    it('exits with 1 when --all and no workspaces found', async () => {
      mockListAllWorkspacePaths.mockResolvedValue([]);

      await program.parseAsync(['node', 'test', 'workflow', 'scheduler:start', '--all']);

      expect(mockListAllWorkspacePaths).toHaveBeenCalledTimes(1);
      expect(mockWorkflowStart).not.toHaveBeenCalled();
      expect(exitCode).toBe(1);
    });

    it('passes --poll-interval and --max-concurrent to workflow args', async () => {
      await program.parseAsync([
        'node',
        'test',
        'workflow',
        'scheduler:start',
        '--workspace',
        '/w',
        '--poll-interval',
        '60',
        '--max-concurrent',
        '10',
      ]);

      expect(mockWorkflowStart).toHaveBeenCalledTimes(1);
      expect(mockWorkflowStart).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          args: [
            {
              workspacePath: '/w',
              pollIntervalSeconds: 60,
              maxConcurrentTasks: 10,
              enabled: true,
            },
          ],
        })
      );
    });
  });

  describe('scheduler:stop', () => {
    it('calls cancel when workflow-id is provided', async () => {
      await program.parseAsync(['node', 'test', 'workflow', 'scheduler:stop', 'task-scheduler-123']);

      expect(mockGetHandle).toHaveBeenCalledWith('task-scheduler-123');
      expect(mockCancel).toHaveBeenCalledTimes(1);
    });

    it('does not call cancel when workflow-id is omitted', async () => {
      await program.parseAsync(['node', 'test', 'workflow', 'scheduler:stop']);

      expect(mockGetHandle).not.toHaveBeenCalled();
      expect(mockCancel).not.toHaveBeenCalled();
    });
  });
});
