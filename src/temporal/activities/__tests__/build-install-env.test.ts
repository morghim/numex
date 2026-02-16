/**
 * Unit tests: install path (ensureDependencies) is called with env.NODE_ENV === 'development'.
 * Issue #96: Set NODE_ENV=development so npm install includes devDependencies.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockExecCommand = vi.fn();
const mockFsAccess = vi.fn();
const mockFsLstat = vi.fn();
const mockFsReadFile = vi.fn();

vi.mock('../../../utils/shell.js', () => ({
  execCommand: (...args: unknown[]) => mockExecCommand(...args),
}));

vi.mock('../../../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

// build.activities uses dynamic import('fs'), so this mock is used when the activity runs
vi.mock('fs', () => ({
  promises: {
    access: (...args: unknown[]) => mockFsAccess(...args),
    lstat: (...args: unknown[]) => mockFsLstat(...args),
    readFile: (...args: unknown[]) => mockFsReadFile(...args),
  },
}));

import { runBuildChecksActivity } from '../build.activities';

describe('Install path env.NODE_ENV=development', () => {
  const workspacePath = '/test/workspace/node-project';

  beforeEach(() => {
    vi.clearAllMocks();
    // package.json exists
    mockFsAccess.mockImplementation((path: string) => {
      if (path.endsWith('package.json')) return Promise.resolve();
      if (path.endsWith('Makefile')) return Promise.reject(Object.assign(new Error('not found'), { code: 'ENOENT' }));
      if (path.endsWith('pnpm-lock.yaml') || path.endsWith('package-lock.json')) return Promise.reject(new Error('not found'));
      return Promise.reject(new Error('unexpected path'));
    });
    // node_modules missing -> triggers install
    mockFsLstat.mockRejectedValue(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }));
    mockFsReadFile.mockResolvedValue(JSON.stringify({ scripts: { build: 'echo build' } }));
    // install succeeds, then build succeeds
    mockExecCommand
      .mockResolvedValueOnce({ stdout: 'Dependencies installed', stderr: '' })
      .mockResolvedValueOnce({ stdout: 'Build output', stderr: '' });
  });

  it('calls install execCommand with env.NODE_ENV === "development"', async () => {
    await runBuildChecksActivity({
      workspacePath,
      mode: 'check',
      timeoutMs: 30000,
    });

    const installCalls = mockExecCommand.mock.calls.filter(
      (call: unknown[]) => (call[0] as string).includes('install') || (call[0] as string).includes('ci')
    );
    expect(installCalls.length).toBeGreaterThanOrEqual(1);
    const firstInstallCall = installCalls[0];
    const options = firstInstallCall?.[1] as { cwd?: string; env?: NodeJS.ProcessEnv };
    expect(options?.env?.NODE_ENV).toBe('development');
  });

  it('calls fallback install execCommand with env.NODE_ENV === "development"', async () => {
    // Override default mock: first install fails, fallback succeeds, then build succeeds
    mockExecCommand.mockReset();
    mockExecCommand
      .mockRejectedValueOnce(new Error('frozen lockfile'))
      .mockResolvedValueOnce({ stdout: 'Dependencies installed (fallback)', stderr: '' })
      .mockResolvedValueOnce({ stdout: 'Build output', stderr: '' });

    await runBuildChecksActivity({
      workspacePath,
      mode: 'check',
      timeoutMs: 30000,
    });

    const installCalls = mockExecCommand.mock.calls.filter(
      (call: unknown[]) => (call[0] as string).includes('install') || (call[0] as string).includes('ci')
    );
    expect(installCalls.length).toBeGreaterThanOrEqual(2); // primary + fallback
    const fallbackCall = installCalls[1];
    const options = fallbackCall?.[1] as { cwd?: string; env?: NodeJS.ProcessEnv };
    expect(options?.env?.NODE_ENV).toBe('development');
  });
});
