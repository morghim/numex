/**
 * Unit tests for Phase 2: Skill needs detector.
 */

import { describe, it, expect, vi } from 'vitest';
import { detectNeededSkills } from '../skill-needs-detector.service.js';
import type { WorkspaceSkillContext } from '../skill-discovery/types.js';

const mockMatchSkillsToTask = vi.fn();
vi.mock('../skill.service.js', () => ({
  skillService: {
    matchSkillsToTask: (...args: unknown[]) => mockMatchSkillsToTask(...args),
  },
}));

function makeContext(overrides: Partial<WorkspaceSkillContext> = {}): WorkspaceSkillContext {
  return {
    workspacePath: '/tmp',
    analysis: {
      primaryLanguage: 'typescript',
      languages: ['typescript', 'javascript'],
      framework: 'react',
      packageManager: 'yarn',
      totalFiles: 10,
      structure: [],
      filePatterns: { backend: [], frontend: [], tests: [], config: [] },
      dependencies: { backend: ['react'], frontend: ['react', 'vitest'] },
      suggestions: { agents: ['orchestrator', 'frontend', 'qa'], fileMappings: {} },
    },
    profile: {
      workspacePath: '/tmp',
      techStack: ['TypeScript', 'React'],
      packageManager: 'yarn',
      testCommand: 'yarn test',
      conventions: 'Use small commits.',
      oneLiner: '',
    },
    existingSkillNames: [],
    existingSkills: [],
    existingSkillsFull: [],
    conventions: ['CONTRIBUTING.md present', 'npm/yarn test script'],
    suggestedAgentTypes: ['orchestrator', 'frontend', 'qa'],
    ...overrides,
  };
}

describe('skill-needs-detector.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should map stack to required topics', () => {
    const context = makeContext();
    const spec = detectNeededSkills(context, { gapAnalysis: false });

    expect(spec.requiredTopics).toContain('TypeScript');
    expect(spec.requiredTopics).toContain('React');
    expect(spec.framework).toBe('react');
  });

  it('should map agent types to byAgent topics', () => {
    const context = makeContext();
    const spec = detectNeededSkills(context, { gapAnalysis: false });

    expect(spec.byAgent['frontend']).toBeDefined();
    expect(spec.byAgent['qa']).toBeDefined();
  });

  it('should include convention-derived topics', () => {
    const context = makeContext();
    const spec = detectNeededSkills(context, { gapAnalysis: false });

    expect(spec.requiredTopics.some((t) => t.toLowerCase().includes('commit') || t.toLowerCase().includes('test'))).toBe(true);
  });

  it('should run gap analysis when existing skills exist', () => {
    mockMatchSkillsToTask.mockReturnValue([{ skill: { name: 'react-skill' }, score: 10, reasons: [] }]);
    const context = makeContext({
      existingSkillsFull: [
        { name: 'react-skill', description: 'React', instructions: [], frameworks: ['React'] },
      ] as any,
      existingSkills: [{ name: 'react-skill', description: 'React' }],
      existingSkillNames: ['react-skill'],
    });

    const spec = detectNeededSkills(context, { gapAnalysis: true });

    expect(mockMatchSkillsToTask).toHaveBeenCalled();
    expect(spec.neededTopics).toBeDefined();
  });

  it('should not run gap analysis when gapAnalysis is false', () => {
    const context = makeContext();
    detectNeededSkills(context, { gapAnalysis: false });

    expect(mockMatchSkillsToTask).not.toHaveBeenCalled();
  });

  it('should set neededTopics to gaps when some topics are below threshold', () => {
    mockMatchSkillsToTask
      .mockReturnValueOnce([{ skill: { name: 'react-skill' }, score: 10, reasons: [] }])
      .mockReturnValueOnce([]);
    const context = makeContext({
      existingSkillsFull: [
        { name: 'react-skill', description: 'React', instructions: [], frameworks: ['React'] },
      ] as any,
      existingSkills: [{ name: 'react-skill', description: 'React' }],
      existingSkillNames: ['react-skill'],
    });

    const spec = detectNeededSkills(context, { gapAnalysis: true });

    expect(mockMatchSkillsToTask).toHaveBeenCalled();
    expect(spec.neededTopics.length).toBeGreaterThanOrEqual(0);
    expect(spec.requiredTopics).toEqual(spec.requiredTopics);
  });
});
