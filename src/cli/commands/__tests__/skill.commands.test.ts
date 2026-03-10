/**
 * Unit Tests for Skill CLI Commands
 * Tests skill list, create, add (with mocked fetch and approval).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Command } from 'commander';
import { registerSkillCommands } from '../skill.commands.js';

const mockDiscoverSkills = vi.fn();
const mockCreateSkill = vi.fn();
const mockParseSkillContent = vi.fn();
const mockAddSkillFromContent = vi.fn();

const mockValidateSkillDefinition = vi.fn();
vi.mock('../../../services/skill.service.js', () => ({
  skillService: {
    discoverSkills: (...args: unknown[]) => mockDiscoverSkills(...args),
    createSkill: (...args: unknown[]) => mockCreateSkill(...args),
    parseSkillContent: (...args: unknown[]) => mockParseSkillContent(...args),
    validateSkillDefinition: (...args: unknown[]) => mockValidateSkillDefinition(...args),
    addSkillFromContent: (...args: unknown[]) => mockAddSkillFromContent(...args),
    applySkill: vi.fn(),
  },
}));

const mockFetchRemoteContent = vi.fn();
vi.mock('../../../services/remote-fetch.service.js', () => ({
  fetchRemoteContent: (...args: unknown[]) => mockFetchRemoteContent(...args),
}));

const mockShowPreviewSummary = vi.fn();
const mockConfirmApproval = vi.fn();
const mockConfirmMultiSelect = vi.fn();
vi.mock('../../utils/approval.js', () => ({
  showPreviewSummary: (...args: unknown[]) => mockShowPreviewSummary(...args),
  confirmApproval: (...args: unknown[]) => mockConfirmApproval(...args),
  confirmMultiSelect: (...args: unknown[]) => mockConfirmMultiSelect(...args),
  buildAddPreview: (name: string, sourceUrl: string, desc: string) =>
    `Name: ${name}\nSource: ${sourceUrl}\nDescription: ${desc}`,
}));

const mockRunDiscoverPhases = vi.fn();
const mockAddApprovedCandidates = vi.fn();
const mockCheckCursorCompatibility = vi.fn();
vi.mock('../../../services/skill-discover-orchestrator.service.js', () => ({
  runDiscoverPhases: (...args: unknown[]) => mockRunDiscoverPhases(...args),
  addApprovedCandidates: (...args: unknown[]) => mockAddApprovedCandidates(...args),
}));
vi.mock('../../../services/skill-cursor-compat.service.js', () => ({
  checkCursorCompatibility: (...args: unknown[]) => mockCheckCursorCompatibility(...args),
}));

describe('Skill CLI Commands', () => {
  let program: Command;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.name('test').version('1.0.0');
    registerSkillCommands(program);
    mockDiscoverSkills.mockResolvedValue([]);
    mockCreateSkill.mockResolvedValue('/tmp/.opencode/skills/foo.md');
    mockAddSkillFromContent.mockResolvedValue('/tmp/.opencode/skills/added/SKILL.md');
    mockFetchRemoteContent.mockResolvedValue({
      content: '# My Skill\n\nDescription here.',
      inferredName: 'added',
      sourceUrl: 'https://example.com/skill.md',
    });
    mockParseSkillContent.mockReturnValue({ name: 'added', description: 'Description here.' });
    mockValidateSkillDefinition.mockReturnValue({ valid: true, errors: [] });
    mockConfirmApproval.mockResolvedValue(true);
  });

  describe('skill add', () => {
    it('should call fetchRemoteContent and addSkillFromContent when --yes', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      await program.parseAsync([
        'node',
        'test',
        'skill',
        'add',
        'https://example.com/skill.md',
        '--yes',
        '--workspace',
        '/tmp/skill-add-test',
      ]);
      expect(mockFetchRemoteContent).toHaveBeenCalledWith('https://example.com/skill.md');
      expect(mockParseSkillContent).toHaveBeenCalledWith('# My Skill\n\nDescription here.');
      expect(mockShowPreviewSummary).toHaveBeenCalled();
      expect(mockConfirmApproval).toHaveBeenCalledWith(
        expect.objectContaining({ yes: true })
      );
      expect(mockAddSkillFromContent).toHaveBeenCalledWith(
        '/tmp/skill-add-test',
        '# My Skill\n\nDescription here.',
        'added'
      );
      exitSpy.mockRestore();
    });
  });

  describe('skill discover', () => {
    beforeEach(() => {
      mockRunDiscoverPhases.mockResolvedValue({
        context: {
          analysis: { primaryLanguage: 'typescript', framework: 'react', existingSkillNames: [] },
          existingSkillNames: [],
          spec: { requiredTopics: ['React'], neededTopics: ['React'], byAgent: {} },
        },
        spec: { requiredTopics: ['React'], neededTopics: ['React'], byAgent: {} },
        candidatesWithContent: [
          {
            source: 'file:///create-skill',
            content: '---\nname: create-skill\ndescription: Create skills\n---\n# create-skill',
            inferredName: 'create-skill',
            parsed: { name: 'create-skill', description: 'Create skills', instructions: [] },
            securityReport: { level: 'low' as const, findings: [] },
          },
        ],
      });
      mockCheckCursorCompatibility.mockReturnValue({ compatible: true, errors: [], warnings: [] });
      mockConfirmMultiSelect.mockResolvedValue(['create-skill']);
      mockAddApprovedCandidates.mockResolvedValue({
        added: ['/tmp/ws/.cursur/skills/create-skill/SKILL.md'],
        skipped: [],
      });
    });

    it('should run discover and add approved skills when --yes', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      await program.parseAsync([
        'node',
        'test',
        'skill',
        'discover',
        '--yes',
        '--workspace',
        '/tmp/ws',
      ]);
      expect(mockRunDiscoverPhases).toHaveBeenCalledWith(
        '/tmp/ws',
        expect.objectContaining({ maxCandidates: 15 })
      );
      expect(mockConfirmMultiSelect).not.toHaveBeenCalled();
      expect(mockAddApprovedCandidates).toHaveBeenCalled();
      expect(mockAddApprovedCandidates.mock.calls[0][1]).toHaveLength(1);
      exitSpy.mockRestore();
    });

    it('should not add when --dry-run', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      await program.parseAsync([
        'node',
        'test',
        'skill',
        'discover',
        '--dry-run',
        '--workspace',
        '/tmp/ws',
      ]);
      expect(mockRunDiscoverPhases).toHaveBeenCalled();
      expect(mockAddApprovedCandidates).not.toHaveBeenCalled();
      exitSpy.mockRestore();
    });

    it('should pass --no-gap-analysis as gapAnalysis false', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      await program.parseAsync([
        'node',
        'test',
        'skill',
        'discover',
        '--dry-run',
        '--no-gap-analysis',
        '--workspace',
        '/tmp/ws',
      ]);
      expect(mockRunDiscoverPhases).toHaveBeenCalledWith(
        '/tmp/ws',
        expect.objectContaining({ gapAnalysis: false })
      );
      exitSpy.mockRestore();
    });
  });
});
