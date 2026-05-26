/**
 * Unit tests for skill discover orchestrator (Phases 1–6).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { runDiscoverPhases, addApprovedCandidates } from '../skill-discover-orchestrator.service.js';
import type { SkillCandidateWithContent } from '../skill-discovery/types.js';

const mockReadFile = vi.fn();
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    promises: {
      ...actual.promises,
      readFile: (...args: unknown[]) => mockReadFile(...args),
    },
  };
});

const mockBuildWorkspaceSkillContext = vi.fn();
const mockDetectNeededSkills = vi.fn();
const mockSearchSkillCandidates = vi.fn();
const mockFetchRemoteContent = vi.fn();
const mockCursurAddSkillFromContent = vi.fn();

vi.mock('../workspace-skill-context.service.js', () => ({
  buildWorkspaceSkillContext: (...args: unknown[]) => mockBuildWorkspaceSkillContext(...args),
}));

vi.mock('../skill-needs-detector.service.js', () => ({
  detectNeededSkills: (...args: unknown[]) => mockDetectNeededSkills(...args),
}));

vi.mock('../skill-search.service.js', () => ({
  searchSkillCandidates: (...args: unknown[]) => mockSearchSkillCandidates(...args),
}));

vi.mock('../remote-fetch.service.js', () => ({
  fetchRemoteContent: (...args: unknown[]) => mockFetchRemoteContent(...args),
}));

vi.mock('../skill.service.js', () => ({
  skillService: {
    parseSkillContent: vi.fn((c: string) => {
      const nameMatch = c.match(/^#\s+(.+)$/m);
      const descMatch = c.match(/description[:\s]+(.+)$/m);
      return {
        name: nameMatch?.[1]?.trim() ?? 'unknown',
        description: descMatch?.[1]?.trim() ?? '',
        instructions: [],
      };
    }),
  },
}));

vi.mock('../cursur.service.js', () => ({
  cursurService: {
    addSkillFromContent: (...args: unknown[]) => mockCursurAddSkillFromContent(...args),
  },
}));

describe('skill-discover-orchestrator.service', () => {
  const workspacePath = '/tmp/ws';

  beforeEach(() => {
    vi.clearAllMocks();
    mockReadFile.mockResolvedValue('---\nname: create-skill\ndescription: Create skills\n---\n# create-skill\n\nBody.');
    mockBuildWorkspaceSkillContext.mockResolvedValue({
      workspacePath,
      analysis: { primaryLanguage: 'typescript', framework: 'react', suggestions: { agents: ['frontend'] } },
      profile: {},
      existingSkillNames: [],
      existingSkills: [],
      existingSkillsFull: [],
      conventions: [],
      suggestedAgentTypes: ['frontend'],
    });
    mockDetectNeededSkills.mockReturnValue({
      requiredTopics: ['React'],
      neededTopics: ['React'],
      byAgent: {},
      framework: 'react',
    });
    mockSearchSkillCandidates.mockReturnValue([
      { source: '.cursur/skills-cursor/create-skill/SKILL.md', name: 'create-skill', description: 'Create skills' },
    ]);
    mockFetchRemoteContent.mockRejectedValue(new Error('Not a remote source'));
    mockCursurAddSkillFromContent.mockResolvedValue('/tmp/ws/.cursur/skills/create-skill/SKILL.md');
  });

  describe('runDiscoverPhases', () => {
    it('should run phases 1–4 and return context, spec, and candidates', async () => {
      const result = await runDiscoverPhases(workspacePath, { gapAnalysis: true });

      expect(mockBuildWorkspaceSkillContext).toHaveBeenCalledWith(workspacePath);
      expect(mockDetectNeededSkills).toHaveBeenCalled();
      expect(mockSearchSkillCandidates).toHaveBeenCalled();
      expect(result.context).toBeDefined();
      expect(result.spec).toBeDefined();
      expect(Array.isArray(result.candidatesWithContent)).toBe(true);
    });

    it('should fetch remote source when candidate source is URL', async () => {
      mockSearchSkillCandidates.mockReturnValue([
        { source: 'https://raw.githubusercontent.com/org/repo/main/SKILL.md', name: 'remote-skill' },
      ]);
      mockFetchRemoteContent.mockResolvedValue({
        content: '# remote-skill\n\ndescription',
        inferredName: 'remote-skill',
        sourceUrl: 'https://raw.githubusercontent.com/org/repo/main/SKILL.md',
      });

      const result = await runDiscoverPhases(workspacePath);

      expect(mockFetchRemoteContent).toHaveBeenCalled();
      expect(result.candidatesWithContent.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('addApprovedCandidates', () => {
    it('should add compatible skills to .cursur/skills', async () => {
      const approved: SkillCandidateWithContent[] = [
        {
          source: 'x',
          content: '---\nname: foo\ndescription: Bar\n---\n# foo',
          inferredName: 'foo',
          parsed: { name: 'foo', description: 'Bar', instructions: [] } as any,
          securityReport: { level: 'low', findings: [] },
        },
      ];

      const { added, skipped } = await addApprovedCandidates(workspacePath, approved);

      expect(mockCursurAddSkillFromContent).toHaveBeenCalledWith(workspacePath, approved[0].content, 'foo');
      expect(added).toHaveLength(1);
      expect(skipped).toHaveLength(0);
    });

    it('should skip incompatible when allowIncompatible is false', async () => {
      const approved: SkillCandidateWithContent[] = [
        {
          source: 'x',
          content: '# No frontmatter',
          inferredName: 'bad',
          parsed: { name: 'bad', description: '', instructions: [] } as any,
          securityReport: { level: 'low', findings: [] },
        },
      ];

      const { added, skipped } = await addApprovedCandidates(workspacePath, approved, { allowIncompatible: false });

      expect(mockCursurAddSkillFromContent).not.toHaveBeenCalled();
      expect(added).toHaveLength(0);
      expect(skipped).toHaveLength(1);
      expect(skipped[0].reason).toMatch(/name|description/);
    });

    it('should add when allowIncompatible is true', async () => {
      const approved: SkillCandidateWithContent[] = [
        {
          source: 'x',
          content: '# No frontmatter',
          inferredName: 'bad',
          parsed: null,
          securityReport: { level: 'low', findings: [] },
        },
      ];

      const { added, skipped } = await addApprovedCandidates(workspacePath, approved, { allowIncompatible: true });

      expect(mockCursurAddSkillFromContent).toHaveBeenCalledWith(workspacePath, approved[0].content, 'bad');
      expect(added).toHaveLength(1);
    });
  });
});
