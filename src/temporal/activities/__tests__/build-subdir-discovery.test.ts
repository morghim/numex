/**
 * Unit tests for subdir discovery and effective workspace path.
 * Covers discoverPackageJsonDirs and getEffectiveWorkspacePathActivity.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import * as shellUtil from '../../../utils/shell.js';

vi.mock('../../../utils/shell.js', () => ({
  execCommand: vi.fn(),
}));

// Mock build strategy so we can control detection at root vs subdir
const mockDetectBuildStrategy = vi.fn();
vi.mock('../build-strategies/index.js', () => ({
  detectBuildStrategy: (...args: unknown[]) => mockDetectBuildStrategy(...args),
}));

vi.mock('../../../utils/sandbox.js', () => ({
  execMaybeInSandbox: vi.fn().mockResolvedValue({ stdout: '', stderr: '' }),
}));

import {
  discoverPackageJsonDirs,
  getEffectiveWorkspacePathActivity,
  runSmartBuildCheckActivity,
} from '../build.activities.js';

describe('discoverPackageJsonDirs', () => {
  let tmpDir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    tmpDir = mkdtempSync(join(tmpdir(), 'numex-build-subdir-'));
  });

  afterEach(() => {
    if (tmpDir && existsSync(tmpDir)) {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('returns empty array when no subdir has package.json', async () => {
    mkdirSync(join(tmpDir, 'empty'), { recursive: true });
    const result = await discoverPackageJsonDirs(tmpDir);
    expect(result).toEqual([]);
  });

  it('finds direct child dirs with package.json', async () => {
    mkdirSync(join(tmpDir, 'frontend'), { recursive: true });
    writeFileSync(join(tmpDir, 'frontend', 'package.json'), '{"name":"frontend"}');
    mkdirSync(join(tmpDir, 'api'), { recursive: true });
    writeFileSync(join(tmpDir, 'api', 'package.json'), '{"name":"api"}');
    mkdirSync(join(tmpDir, 'no-pkg'), { recursive: true });

    const result = await discoverPackageJsonDirs(tmpDir);
    expect(result.sort()).toEqual(['api', 'frontend']);
  });

  it('finds nested dirs with package.json', async () => {
    mkdirSync(join(tmpDir, 'apps', 'web'), { recursive: true });
    writeFileSync(join(tmpDir, 'apps', 'web', 'package.json'), '{}');
    mkdirSync(join(tmpDir, 'apps', 'native'), { recursive: true });
    writeFileSync(join(tmpDir, 'apps', 'native', 'package.json'), '{}');

    const result = await discoverPackageJsonDirs(tmpDir);
    expect(result.sort()).toEqual(['apps/native', 'apps/web']);
  });

  it('skips node_modules', async () => {
    mkdirSync(join(tmpDir, 'node_modules', 'foo'), { recursive: true });
    writeFileSync(join(tmpDir, 'node_modules', 'foo', 'package.json'), '{}');

    const result = await discoverPackageJsonDirs(tmpDir);
    expect(result).toEqual([]);
  });

  it('respects maxDepth', async () => {
    // Only recurse into dirs without package.json. a/ and a/b/ have no pkg, a/b/c/ has pkg.
    mkdirSync(join(tmpDir, 'a', 'b', 'c'), { recursive: true });
    writeFileSync(join(tmpDir, 'a', 'b', 'c', 'package.json'), '{}');

    const resultDepth2 = await discoverPackageJsonDirs(tmpDir, { maxDepth: 2 });
    expect(resultDepth2).not.toContain('a/b/c'); // c is at depth 3, we stop at 2

    const resultDepth3 = await discoverPackageJsonDirs(tmpDir, { maxDepth: 3 });
    expect(resultDepth3).toContain('a/b/c');
  });
});

describe('getEffectiveWorkspacePathActivity', () => {
  let tmpDir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    tmpDir = mkdtempSync(join(tmpdir(), 'numex-effective-path-'));
    vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
  });

  afterEach(() => {
    if (tmpDir && existsSync(tmpDir)) {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('returns workspacePath when root has a strategy', async () => {
    mockDetectBuildStrategy.mockResolvedValue({
      strategy: { name: 'node' },
      context: { scripts: {}, isMonorepo: false, workspaceGlobs: [], pm: 'yarn' },
    });

    const result = await getEffectiveWorkspacePathActivity(tmpDir);
    expect(result.effectivePath).toBe(tmpDir);
    expect(result.subdir).toBeUndefined();
    expect(mockDetectBuildStrategy).toHaveBeenCalledWith(tmpDir);
  });

  it('returns subdir path when root has no strategy and one subdir has package.json', async () => {
    mockDetectBuildStrategy.mockResolvedValue(null);
    mkdirSync(join(tmpDir, 'frontend'), { recursive: true });
    writeFileSync(join(tmpDir, 'frontend', 'package.json'), '{"name":"frontend"}');
    vi.mocked(shellUtil.execCommand).mockImplementation((cmd: string) => {
      if (cmd.includes('git') && cmd.includes('name-only')) {
        return Promise.resolve({ stdout: 'frontend/src/index.ts', stderr: '' });
      }
      return Promise.resolve({ stdout: '', stderr: '' });
    });

    const result = await getEffectiveWorkspacePathActivity(tmpDir);
    expect(result.effectivePath).toBe(join(tmpDir, 'frontend'));
    expect(result.subdir).toBe('frontend');
  });

  it('returns first affected subdir when multiple subdirs and changed files map to one', async () => {
    mockDetectBuildStrategy.mockResolvedValue(null);
    mkdirSync(join(tmpDir, 'frontend'), { recursive: true });
    writeFileSync(join(tmpDir, 'frontend', 'package.json'), '{}');
    mkdirSync(join(tmpDir, 'api'), { recursive: true });
    writeFileSync(join(tmpDir, 'api', 'package.json'), '{}');
    vi.mocked(shellUtil.execCommand).mockImplementation((cmd: string) => {
      if (cmd.includes('git') && cmd.includes('name-only')) {
        return Promise.resolve({ stdout: 'api/src/handler.ts', stderr: '' });
      }
      return Promise.resolve({ stdout: '', stderr: '' });
    });

    const result = await getEffectiveWorkspacePathActivity(tmpDir);
    expect(result.effectivePath).toBe(join(tmpDir, 'api'));
    expect(result.subdir).toBe('api');
  });

  it('returns first subdir when no changed files (no git or empty)', async () => {
    mockDetectBuildStrategy.mockResolvedValue(null);
    mkdirSync(join(tmpDir, 'frontend'), { recursive: true });
    writeFileSync(join(tmpDir, 'frontend', 'package.json'), '{}');
    vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });

    const result = await getEffectiveWorkspacePathActivity(tmpDir);
    expect(result.effectivePath).toBe(join(tmpDir, 'frontend'));
    expect(result.subdir).toBe('frontend');
  });

  it('returns workspacePath when no strategy and no subdirs with package.json', async () => {
    mockDetectBuildStrategy.mockResolvedValue(null);
    mkdirSync(join(tmpDir, 'empty'), { recursive: true });

    const result = await getEffectiveWorkspacePathActivity(tmpDir);
    expect(result.effectivePath).toBe(tmpDir);
    expect(result.subdir).toBeUndefined();
  });
});

describe('runSmartBuildCheckActivity with subdir package.json', () => {
  let tmpDir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    tmpDir = mkdtempSync(join(tmpdir(), 'numex-smart-build-'));
    vi.mocked(shellUtil.execCommand).mockResolvedValue({ stdout: '', stderr: '' });
  });

  afterEach(() => {
    if (tmpDir && existsSync(tmpDir)) {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('runs build and test in subdir when root has no strategy', async () => {
    mkdirSync(join(tmpDir, 'frontend'), { recursive: true });
    writeFileSync(
      join(tmpDir, 'frontend', 'package.json'),
      JSON.stringify({
        name: 'frontend',
        scripts: { build: 'echo build', test: 'echo test' },
      })
    );
    writeFileSync(join(tmpDir, 'frontend', 'package-lock.json'), '{}');

    mockDetectBuildStrategy
      .mockResolvedValueOnce(null) // ensureDependencies(root)
      .mockResolvedValueOnce(null) // detected at root
      .mockResolvedValueOnce(null) // detectProject(root)
      .mockResolvedValue({
        strategy: {
          name: 'node',
          promptLabel: () => 'yarn (Node.js)',
          buildCommand: () => 'npm run build',
          testCommand: () => 'npm test',
          dockerImage: () => 'node:20-slim',
        },
        context: { scripts: { build: 'echo build', test: 'echo test' }, isMonorepo: false, workspaceGlobs: [], pm: 'npm' },
      });

    vi.mocked(shellUtil.execCommand).mockImplementation((cmd: string) => {
      if (cmd.includes('git') && cmd.includes('name-only')) {
        return Promise.resolve({ stdout: 'frontend/src/index.ts', stderr: '' });
      }
      return Promise.resolve({ stdout: '', stderr: '' });
    });

    const result = await runSmartBuildCheckActivity({
      workspacePath: tmpDir,
      timeoutMs: 10_000,
    });

    expect(result.ok).toBe(true);
    expect(result.isMonorepo).toBe(false);
    expect(result.affectedWorkspaces).toContain('frontend');
    expect(result.steps.some((s) => s.label === 'build frontend' && s.ok)).toBe(true);
    expect(result.steps.some((s) => s.label === 'test frontend' && s.ok)).toBe(true);
    expect(result.strategyInfo).toBeDefined();
    expect(result.strategyInfo?.buildCommand).toBe('npm run build');
    expect(result.strategyInfo?.testCommand).toBe('npm test');
  });
});
