/**
 * Unit tests for Phase 1: Workspace skill context.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { buildWorkspaceSkillContext } from '../workspace-skill-context.service.js';
import { clearProjectProfileCache } from '../project-profile.service.js';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

vi.mock('../codebase-analysis.service.js', () => ({
  analyzeCodebase: vi.fn().mockResolvedValue({
    primaryLanguage: 'typescript',
    languages: ['typescript', 'javascript'],
    framework: 'react',
    packageManager: 'yarn',
    totalFiles: 10,
    structure: ['src'],
    filePatterns: { backend: [], frontend: ['src/App.tsx'], tests: [], config: [] },
    dependencies: { backend: ['react'], frontend: ['react'] },
    suggestions: { agents: ['orchestrator', 'frontend'], fileMappings: { frontend: ['src/App.tsx'] } },
  }),
}));

const mockDiscoverSkills = vi.fn();
vi.mock('../skill.service.js', () => ({
  skillService: {
    discoverSkills: (...args: unknown[]) => mockDiscoverSkills(...args),
  },
}));

vi.mock('../project-profile.service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../project-profile.service.js')>();
  return {
    ...actual,
    getProjectProfile: vi.fn().mockResolvedValue({
      workspacePath: '/tmp',
      techStack: ['TypeScript', 'React'],
      packageManager: 'yarn' as const,
      testCommand: 'yarn test',
      conventions: 'Use small commits.',
      oneLiner: 'Project: TypeScript, React. Package manager: yarn. Test: yarn test.',
    }),
  };
});

describe('workspace-skill-context.service', () => {
  let tmpDir: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    clearProjectProfileCache();
    tmpDir = path.join(os.tmpdir(), `skill-context-${Date.now()}`);
    await fs.mkdir(tmpDir, { recursive: true });
    mockDiscoverSkills.mockResolvedValue([
      { name: 'existing-skill', description: 'Existing', triggers: [], frameworks: ['React'] },
    ]);
  });

  it('should build context with analysis, profile, and existing skills', async () => {
    const context = await buildWorkspaceSkillContext(tmpDir);

    expect(context.workspacePath).toBe(tmpDir);
    expect(context.analysis.primaryLanguage).toBe('typescript');
    expect(context.analysis.framework).toBe('react');
    expect(context.profile.techStack).toContain('React');
    expect(context.existingSkillNames).toEqual(['existing-skill']);
    expect(context.existingSkills).toHaveLength(1);
    expect(context.existingSkillsFull).toHaveLength(1);
    expect(context.suggestedAgentTypes).toContain('frontend');
    expect(context.conventions).toBeDefined();
  });

  it('should include existingSkillsFull for gap analysis', async () => {
    const context = await buildWorkspaceSkillContext(tmpDir);

    expect(context.existingSkillsFull[0]).toMatchObject({
      name: 'existing-skill',
      description: 'Existing',
      frameworks: ['React'],
    });
  });

  it('should detect conventions when CONTRIBUTING.md exists', async () => {
    await fs.writeFile(path.join(tmpDir, 'CONTRIBUTING.md'), '# Contribute', 'utf-8');
    const context = await buildWorkspaceSkillContext(tmpDir);

    expect(context.conventions).toContain('CONTRIBUTING.md present');
  });
});
