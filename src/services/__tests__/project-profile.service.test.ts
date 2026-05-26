/**
 * Unit tests for Project Profile Service
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getProjectProfile, clearProjectProfileCache } from '../project-profile.service.js';

const mockStat = vi.fn();
const mockReadFile = vi.fn();
vi.mock('fs', () => ({
  promises: {
    stat: (...args: unknown[]) => mockStat(...args),
    readFile: (...args: unknown[]) => mockReadFile(...args),
  },
}));
vi.mock('../../utils/logger.js', () => ({ logger: { info: vi.fn() } }));

describe('Project Profile Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearProjectProfileCache();
  });
  afterEach(() => clearProjectProfileCache());

  it('returns profile with npm when package.json exists', async () => {
    mockStat.mockImplementation((p: unknown) => {
      const path = String(p).replace(/\\/g, '/');
      if (path.includes('package.json')) return Promise.resolve({});
      return Promise.reject(new Error('ENOENT'));
    });
    mockReadFile.mockResolvedValue(JSON.stringify({ name: 'test', scripts: { test: 'vitest' } }));

    const profile = await getProjectProfile('/workspace');

    expect(profile.packageManager).toBe('npm');
    expect(profile.techStack.length).toBeGreaterThanOrEqual(0);
    expect(profile.testCommand).toContain('test');
    expect(profile.oneLiner).toBeDefined();
  });

  it('returns unknown package manager when no manifest found', async () => {
    mockStat.mockRejectedValue(new Error('ENOENT'));

    const profile = await getProjectProfile('/empty');

    expect(profile.packageManager).toBe('unknown');
    expect(profile.oneLiner).toBeDefined();
  });

  it('caches profile for same workspace', async () => {
    mockStat.mockRejectedValue(new Error('ENOENT'));

    const a = await getProjectProfile('/same');
    const b = await getProjectProfile('/same');

    expect(a).toEqual(b);
  });

  it('detects yarn when yarn.lock exists', async () => {
    mockStat.mockImplementation((p: unknown) => {
      const path = String(p).replace(/\\/g, '/');
      if (path.includes('package.json') || path.includes('yarn.lock')) return Promise.resolve({});
      return Promise.reject(new Error('ENOENT'));
    });
    mockReadFile.mockResolvedValue(JSON.stringify({ name: 'yarn-app', scripts: { test: 'jest' } }));

    const profile = await getProjectProfile('/yarn-ws');

    expect(profile.packageManager).toBe('yarn');
    expect(profile.testCommand).toBe('yarn test');
  });

  it('detects pnpm when pnpm-lock.yaml exists', async () => {
    mockStat.mockImplementation((p: unknown) => {
      const path = String(p).replace(/\\/g, '/');
      if (path.includes('package.json') || path.includes('pnpm-lock.yaml')) return Promise.resolve({});
      return Promise.reject(new Error('ENOENT'));
    });
    mockReadFile.mockResolvedValue(JSON.stringify({ name: 'pnpm-app', scripts: { test: 'vitest' } }));

    const profile = await getProjectProfile('/pnpm-ws');

    expect(profile.packageManager).toBe('pnpm');
    expect(profile.testCommand).toBe('pnpm test');
  });

  it('detects pip when requirements.txt exists and no package.json', async () => {
    mockStat.mockImplementation((p: unknown) => {
      const path = String(p).replace(/\\/g, '/');
      if (path.includes('requirements.txt')) return Promise.resolve({});
      return Promise.reject(new Error('ENOENT'));
    });
    mockReadFile.mockRejectedValue(new Error('ENOENT'));

    const profile = await getProjectProfile('/python-ws');

    expect(profile.packageManager).toBe('pip');
    expect(profile.testCommand).toBe('pytest');
    expect(profile.techStack).toContain('Python');
  });

  it('detects go when go.mod exists and no package.json', async () => {
    mockStat.mockImplementation((p: unknown) => {
      const path = String(p).replace(/\\/g, '/');
      if (path.includes('go.mod')) return Promise.resolve({});
      return Promise.reject(new Error('ENOENT'));
    });
    mockReadFile.mockRejectedValue(new Error('ENOENT'));

    const profile = await getProjectProfile('/go-ws');

    expect(profile.packageManager).toBe('go');
    expect(profile.testCommand).toBe('go test ./...');
    expect(profile.techStack).toContain('Go');
  });

  it('uses build script when test script is missing', async () => {
    mockStat.mockImplementation((p: unknown) => {
      const path = String(p).replace(/\\/g, '/');
      if (path.includes('package.json')) return Promise.resolve({});
      return Promise.reject(new Error('ENOENT'));
    });
    mockReadFile.mockResolvedValue(JSON.stringify({ scripts: { build: 'tsc' } }));

    const profile = await getProjectProfile('/build-only');

    expect(profile.testCommand).toBe('npm run build');
  });

  it('falls back to npm test when package.json has no scripts', async () => {
    mockStat.mockImplementation((p: unknown) => {
      const path = String(p).replace(/\\/g, '/');
      if (path.includes('package.json')) return Promise.resolve({});
      return Promise.reject(new Error('ENOENT'));
    });
    mockReadFile.mockResolvedValue(JSON.stringify({}));

    const profile = await getProjectProfile('/no-scripts');

    expect(profile.testCommand).toBe('npm test');
  });

  it('returns run tests when package manager unknown and no package.json', async () => {
    mockStat.mockRejectedValue(new Error('ENOENT'));

    const profile = await getProjectProfile('/empty2');

    expect(profile.testCommand).toBe('run tests');
  });

  it('adds Vitest/Jest to tech stack when vitest or jest in deps', async () => {
    mockStat.mockImplementation((p: unknown) => {
      const path = String(p).replace(/\\/g, '/');
      if (path.includes('package.json')) return Promise.resolve({});
      return Promise.reject(new Error('ENOENT'));
    });
    mockReadFile.mockResolvedValue(
      JSON.stringify({ dependencies: {}, devDependencies: { vitest: '^1.0.0', typescript: '^5.0.0' } }),
    );

    const profile = await getProjectProfile('/vitest-ws');

    expect(profile.techStack).toContain('Vitest/Jest');
    expect(profile.techStack).toContain('TypeScript');
  });
});
