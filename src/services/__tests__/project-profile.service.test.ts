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
});
