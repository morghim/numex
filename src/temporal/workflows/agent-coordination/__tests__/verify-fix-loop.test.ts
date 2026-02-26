/**
 * Unit tests for verify-fix-loop helper
 * Tests types and behavior with mocked activities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  verifyAndFixLoop,
  type VerifyFixLoopParams,
  type VerifyFixResult,
  type VerifyFixLoopActivities,
} from '../verify-fix-loop.js';

vi.mock('@temporalio/workflow', () => ({
  log: { info: vi.fn(), warn: vi.fn() },
}));

describe('verify-fix-loop', () => {
  describe('VerifyFixLoopParams and VerifyFixResult types', () => {
    it('accepts valid params with optional fields', () => {
      const params: VerifyFixLoopParams = {
        agentWorkspacePath: '/ws/agent',
        taskId: 'task-1',
      };
      expect(params.maxAttempts).toBeUndefined();
      const withOpts: VerifyFixLoopParams = {
        ...params,
        resumeSessionId: 'ses_1',
        maxAttempts: 2,
      };
      expect(withOpts.maxAttempts).toBe(2);
    });

    it('VerifyFixResult has required shape', () => {
      const result: VerifyFixResult = {
        allPassed: true,
        buildPassed: true,
        lintPassed: true,
        testsPassed: true,
        fixAttempts: 0,
      };
      expect(result.allPassed).toBe(true);
      expect(result.fixedOnAttempt).toBeUndefined();
    });
  });

  describe('verifyAndFixLoop', () => {
    let mockActivities: VerifyFixLoopActivities;

    beforeEach(() => {
      mockActivities = {
        runBuildChecksActivity: vi.fn(),
        runLintActivity: vi.fn(),
        getAgentResponseActivity: vi.fn(),
        commitAndPushTodoChangesActivity: vi.fn(),
      };
    });

    it('returns allPassed true when build and lint pass on first attempt', async () => {
      vi.mocked(mockActivities.runBuildChecksActivity).mockResolvedValue({
        ok: true,
        steps: [
          { label: 'yarn build', ok: true, stdout: '', stderr: '' },
          { label: 'yarn test', ok: true, stdout: '', stderr: '' },
        ],
      });
      vi.mocked(mockActivities.runLintActivity).mockResolvedValue({
        ok: true,
        stdout: '',
        stderr: '',
      });

      const result = await verifyAndFixLoop(
        { agentWorkspacePath: '/ws', taskId: 't1', maxAttempts: 3 },
        mockActivities
      );

      expect(result.allPassed).toBe(true);
      expect(result.buildPassed).toBe(true);
      expect(result.lintPassed).toBe(true);
      expect(result.testsPassed).toBe(true);
      expect(result.fixAttempts).toBe(0);
      expect(mockActivities.getAgentResponseActivity).not.toHaveBeenCalled();
    });

    it('calls agent and re-runs when build fails on first attempt then passes', async () => {
      let buildCalls = 0;
      vi.mocked(mockActivities.runBuildChecksActivity).mockImplementation(async () => {
        buildCalls++;
        if (buildCalls === 1) {
          return {
            ok: false,
            steps: [
              { label: 'yarn build', ok: false, stdout: '', stderr: 'TS2307: Cannot find module' },
              { label: 'yarn test', ok: true, stdout: '', stderr: '' },
            ],
          };
        }
        return {
          ok: true,
          steps: [
            { label: 'yarn build', ok: true, stdout: '', stderr: '' },
            { label: 'yarn test', ok: true, stdout: '', stderr: '' },
          ],
        };
      });
      vi.mocked(mockActivities.runLintActivity).mockResolvedValue({
        ok: true,
        stdout: '',
        stderr: '',
      });
      vi.mocked(mockActivities.getAgentResponseActivity).mockResolvedValue({ text: 'Fixed' });
      vi.mocked(mockActivities.commitAndPushTodoChangesActivity).mockResolvedValue({
        committed: true,
        pushed: false,
      });

      const result = await verifyAndFixLoop(
        { agentWorkspacePath: '/ws', taskId: 't1', maxAttempts: 3 },
        mockActivities
      );

      expect(result.allPassed).toBe(true);
      expect(result.fixAttempts).toBe(1);
      expect(result.fixedOnAttempt).toBe(2);
      expect(mockActivities.getAgentResponseActivity).toHaveBeenCalledTimes(1);
      expect(mockActivities.runBuildChecksActivity).toHaveBeenCalledTimes(2);
    });

    it('uses effectiveWorkspacePath for build and lint when provided', async () => {
      vi.mocked(mockActivities.runBuildChecksActivity).mockResolvedValue({
        ok: true,
        steps: [
          { label: 'pnpm run build', ok: true, stdout: '', stderr: '' },
          { label: 'pnpm test', ok: true, stdout: '', stderr: '' },
        ],
      });
      vi.mocked(mockActivities.runLintActivity).mockResolvedValue({
        ok: true,
        stdout: '',
        stderr: '',
      });

      await verifyAndFixLoop(
        {
          agentWorkspacePath: '/ws',
          taskId: 't1',
          effectiveWorkspacePath: '/ws/frontend',
        },
        mockActivities
      );

      expect(mockActivities.runBuildChecksActivity).toHaveBeenCalledWith({
        workspacePath: '/ws/frontend',
        mode: 'tests-full',
        timeoutMs: expect.any(Number),
      });
      expect(mockActivities.runLintActivity).toHaveBeenCalledWith({
        workspacePath: '/ws/frontend',
        timeoutMs: expect.any(Number),
      });
    });

    it('returns allPassed false when max attempts reached and still failing', async () => {
      vi.mocked(mockActivities.runBuildChecksActivity).mockResolvedValue({
        ok: false,
        steps: [
          { label: 'yarn build', ok: false, stdout: '', stderr: 'error' },
          { label: 'yarn test', ok: true, stdout: '', stderr: '' },
        ],
      });
      vi.mocked(mockActivities.runLintActivity).mockResolvedValue({ ok: true, stdout: '', stderr: '' });
      vi.mocked(mockActivities.getAgentResponseActivity).mockResolvedValue({ text: 'Tried' });
      vi.mocked(mockActivities.commitAndPushTodoChangesActivity).mockResolvedValue({
        committed: false,
        pushed: false,
      });

      const result = await verifyAndFixLoop(
        { agentWorkspacePath: '/ws', taskId: 't1', maxAttempts: 2 },
        mockActivities
      );

      expect(result.allPassed).toBe(false);
      expect(result.fixAttempts).toBe(2);
      expect(result.lastErrors).toBeDefined();
      expect(mockActivities.getAgentResponseActivity).toHaveBeenCalledTimes(1);
    });

    it('when lint fails only, includes lint errors in fix prompt', async () => {
      vi.mocked(mockActivities.runBuildChecksActivity).mockResolvedValue({
        ok: true,
        steps: [
          { label: 'yarn build', ok: true, stdout: '', stderr: '' },
          { label: 'yarn test', ok: true, stdout: '', stderr: '' },
        ],
      });
      vi.mocked(mockActivities.runLintActivity)
        .mockResolvedValueOnce({ ok: false, stdout: '', stderr: 'ESLint error' })
        .mockResolvedValueOnce({ ok: true, stdout: '', stderr: '' });
      vi.mocked(mockActivities.getAgentResponseActivity).mockImplementation(async (prompt: string) => {
        expect(prompt).toContain('Lint Errors');
        expect(prompt).toContain('ESLint');
        return { text: 'Fixed lint' };
      });
      vi.mocked(mockActivities.commitAndPushTodoChangesActivity).mockResolvedValue({
        committed: true,
        pushed: false,
      });

      const result = await verifyAndFixLoop(
        { agentWorkspacePath: '/ws', taskId: 't1', maxAttempts: 3 },
        mockActivities
      );

      expect(result.allPassed).toBe(true);
      expect(result.lintPassed).toBe(true);
    });
  });
});
