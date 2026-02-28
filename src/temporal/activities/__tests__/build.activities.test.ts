/**
 * Unit Tests for Build Activities
 * Tests build and test check execution
 */

import { describe, it, expect, vi } from 'vitest';
import * as shellUtil from '../../../utils/shell.js';

// Mock shell utility
vi.mock('../../../utils/shell.js', () => ({
  execCommand: vi.fn(),
}));

// Import after mocks
import { runBuildChecksActivity, runVerifyScriptActivity } from '../build.activities';

describe('Build Activities', () => {
  const workspacePath = process.cwd();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('runBuildChecksActivity', () => {
    it('should run build checks successfully', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({
        stdout: 'Build successful',
        stderr: '',
      });

      const result = await runBuildChecksActivity({
        workspacePath,
        mode: 'check',
        timeoutMs: 30000,
      });

      expect(result.ok).toBe(true);
      expect(result.steps).toHaveLength(1);
      expect(result.steps[0].label).toMatch(/build$/);
      expect(result.steps[0].ok).toBe(true);
      expect(shellUtil.execCommand).toHaveBeenCalledWith(
        expect.stringMatching(/build$/),
        expect.objectContaining({ cwd: workspacePath })
      );
    });

    it('should run tests-full mode', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({
        stdout: 'Success',
        stderr: '',
      });

      const result = await runBuildChecksActivity({
        workspacePath,
        mode: 'tests-full',
        timeoutMs: 60000,
      });

      expect(result.ok).toBe(true);
      expect(result.steps).toHaveLength(2);
      expect(result.steps[0].label).toMatch(/build$/);
      expect(result.steps[1].label).toMatch(/test$/);
    });

    it('should return failure when build fails', async () => {
      vi.mocked(shellUtil.execCommand).mockRejectedValue({
        stdout: '',
        stderr: 'Compilation error',
      });

      const result = await runBuildChecksActivity({
        workspacePath,
        mode: 'check',
        timeoutMs: 30000,
      });

      expect(result.ok).toBe(false);
      expect(result.steps).toHaveLength(1);
      expect(result.steps[0].ok).toBe(false);
      expect(result.steps[0].stderr).toContain('Compilation error');
    });

    it('should handle timeout', async () => {
      vi.mocked(shellUtil.execCommand).mockImplementation(
        () => new Promise((resolve) => setTimeout(resolve, 100000))
      );

      const result = await runBuildChecksActivity({
        workspacePath,
        mode: 'check',
        timeoutMs: 100,
      });

      expect(result.ok).toBe(false);
      expect(result.steps[0].ok).toBe(false);
      expect(result.steps[0].stderr).toContain('timed out');
    });

    it('should stop after first failure', async () => {
      vi.mocked(shellUtil.execCommand)
        .mockRejectedValueOnce({ stdout: '', stderr: 'Build failed' });

      const result = await runBuildChecksActivity({
        workspacePath,
        mode: 'tests-full',
        timeoutMs: 30000,
      });

      expect(result.ok).toBe(false);
      expect(result.steps).toHaveLength(1); // Only build step, test not run
      expect(shellUtil.execCommand).toHaveBeenCalledTimes(1);
    });

    it('should capture stdout and stderr', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({
        stdout: 'Build output here',
        stderr: 'Warning: deprecated',
      });

      const result = await runBuildChecksActivity({
        workspacePath,
        mode: 'check',
        timeoutMs: 30000,
      });

      expect(result.steps[0].stdout).toBe('Build output here');
      expect(result.steps[0].stderr).toBe('Warning: deprecated');
    });

    it('should skip checks for workspace without project manifest', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({
        stdout: 'Success',
        stderr: '',
      });

      const result = await runBuildChecksActivity({
        workspacePath: '/custom/workspace/path',
        mode: 'check',
        timeoutMs: 30000,
      });

      expect(result.ok).toBe(true);
      expect(result.steps).toHaveLength(0);
      expect(shellUtil.execCommand).not.toHaveBeenCalled();
    });

    it('should run only build in check mode', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({
        stdout: 'Success',
        stderr: '',
      });

      const result = await runBuildChecksActivity({
        workspacePath,
        mode: 'check',
        timeoutMs: 30000,
      });

      expect(result.steps).toHaveLength(1);
      expect(result.steps.find((s) => s.label === 'yarn test')).toBeUndefined();
    });

    it('should handle Error objects', async () => {
      vi.mocked(shellUtil.execCommand).mockRejectedValue(new Error('Command failed'));

      const result = await runBuildChecksActivity({
        workspacePath,
        mode: 'check',
        timeoutMs: 30000,
      });

      expect(result.ok).toBe(false);
      expect(result.steps[0].stderr).toContain('Command failed');
    });
  });

  describe('runVerifyScriptActivity', () => {
    it('should return ok true when script succeeds', async () => {
      vi.mocked(shellUtil.execCommand).mockResolvedValue({
        stdout: 'done',
        stderr: '',
      });

      const result = await runVerifyScriptActivity({
        workspacePath,
        script: 'pnpm run ci',
        timeoutMs: 60000,
      });

      expect(result.ok).toBe(true);
      expect(result.stdout).toBe('done');
      expect(result.stderr).toBe('');
      expect(shellUtil.execCommand).toHaveBeenCalledWith(
        'pnpm run ci',
        expect.objectContaining({ cwd: workspacePath, timeoutMs: 60000 })
      );
    });

    it('should return ok false when script fails', async () => {
      vi.mocked(shellUtil.execCommand).mockRejectedValue(
        Object.assign(new Error('exit 1'), { stdout: '', stderr: 'error' })
      );

      const result = await runVerifyScriptActivity({
        workspacePath,
        script: './scripts/verify.sh',
        timeoutMs: 30000,
      });

      expect(result.ok).toBe(false);
      expect(result.stderr).toContain('error');
    });
  });
});
