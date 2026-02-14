/**
 * Integration tests for build activities with Python / Go / Rust fixtures (Issue #83).
 * Uses real detectEcosystems against fixture workspaces; mocks execCommand so no real tooling is required.
 */

import path from 'path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as shellUtil from '../../../utils/shell.js';

vi.mock('../../../utils/shell.js', () => ({
  execCommand: vi.fn(),
}));

import { runBuildChecksActivity } from '../build.activities.js';

const FIXTURES_DIR = path.join(process.cwd(), 'src', 'temporal', 'activities', '__tests__', 'fixtures');

describe('runBuildChecksActivity (multi-language integration)', () => {
  beforeEach(() => {
    vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: 'ok', stderr: '' });
  });

  it('runs poetry install and poetry run pytest for Python (poetry) fixture', async () => {
    const workspacePath = path.join(FIXTURES_DIR, 'python-only');
    const result = await runBuildChecksActivity({
      workspacePath,
      mode: 'tests-full',
      timeoutMs: 30000,
    });

    expect(result.ok).toBe(true);
    expect(result.steps.length).toBeGreaterThanOrEqual(1);
    const calls = vi.mocked(shellUtil.execCommand).mock.calls;
    expect(calls.some(([cmd]) => cmd === 'poetry install')).toBe(true);
    expect(calls.some(([cmd]) => cmd === 'poetry run pytest')).toBe(true);
    calls.forEach(([, opts]) => {
      expect(opts?.cwd).toBe(workspacePath);
    });
  });

  it('runs go build and go test for Go fixture', async () => {
    const workspacePath = path.join(FIXTURES_DIR, 'go-only');
    const result = await runBuildChecksActivity({
      workspacePath,
      mode: 'tests-full',
      timeoutMs: 30000,
    });

    expect(result.ok).toBe(true);
    const calls = vi.mocked(shellUtil.execCommand).mock.calls;
    expect(calls.some(([cmd]) => cmd === 'go build ./...')).toBe(true);
    expect(calls.some(([cmd]) => cmd === 'go test ./...')).toBe(true);
    calls.forEach(([, opts]) => {
      expect(opts?.cwd).toBe(workspacePath);
    });
  });

  it('runs cargo build and cargo test for Rust fixture', async () => {
    const workspacePath = path.join(FIXTURES_DIR, 'rust-only');
    const result = await runBuildChecksActivity({
      workspacePath,
      mode: 'tests-full',
      timeoutMs: 30000,
    });

    expect(result.ok).toBe(true);
    const calls = vi.mocked(shellUtil.execCommand).mock.calls;
    expect(calls.some(([cmd]) => cmd === 'cargo build')).toBe(true);
    expect(calls.some(([cmd]) => cmd === 'cargo test')).toBe(true);
    calls.forEach(([, opts]) => {
      expect(opts?.cwd).toBe(workspacePath);
    });
  });

  it('Python fixture in check mode runs only install (no pytest)', async () => {
    vi.clearAllMocks();
    vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: 'ok', stderr: '' });

    const workspacePath = path.join(FIXTURES_DIR, 'python-only');
    const result = await runBuildChecksActivity({
      workspacePath,
      mode: 'check',
      timeoutMs: 30000,
    });

    expect(result.ok).toBe(true);
    const calls = vi.mocked(shellUtil.execCommand).mock.calls;
    expect(calls.some(([cmd]) => cmd === 'poetry install')).toBe(true);
    expect(calls.some(([cmd]) => cmd === 'poetry run pytest')).toBe(false);
  });
});
