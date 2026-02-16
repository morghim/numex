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
vi.mock('../../utils/approval.js', () => ({
  showPreviewSummary: (...args: unknown[]) => mockShowPreviewSummary(...args),
  confirmApproval: (...args: unknown[]) => mockConfirmApproval(...args),
  buildAddPreview: (name: string, sourceUrl: string, desc: string) =>
    `Name: ${name}\nSource: ${sourceUrl}\nDescription: ${desc}`,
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
});
