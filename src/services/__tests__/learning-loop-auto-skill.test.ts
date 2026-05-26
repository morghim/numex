/**
 * Unit tests for learning-loop auto-skill helpers: buildAutoSkillDefinition, formatAutoSkillMarkdown
 */
import { describe, it, expect } from 'vitest';
import { buildAutoSkillDefinition, formatAutoSkillMarkdown } from '../learning-loop-auto-skill.js';
import type { AutoSkillPattern } from '../learning-loop.types.js';

describe('learning-loop-auto-skill', () => {
  const samplePattern: AutoSkillPattern = {
    id: 'pattern-1',
    patternKeywords: ['fix', 'auth', 'login', 'bug', 'validation'],
    patternFiles: ['src/auth/*.ts', '*.test.ts'],
    patternCommands: ['npm test', 'pnpm lint'],
    lastTaskTitle: 'Fix login validation bug',
    occurrenceCount: 5,
    projectId: 'proj-1',
  };

  describe('buildAutoSkillDefinition', () => {
    it('builds skill with name from first 3 keywords', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      expect(skill.name).toBe('fix-auth-login');
    });

    it('includes description with occurrence count and last task title', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      expect(skill.description).toContain('5 similar tasks');
      expect(skill.description).toContain('Fix login validation bug');
    });

    it('includes instructions with pattern keywords and files', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      expect(skill.instructions.some((i) => i.includes('fix') && i.includes('auth'))).toBe(true);
      expect(skill.instructions.some((i) => i.includes('patternFiles') || i.includes('src/auth'))).toBe(true);
    });

    it('sets commands and triggers from pattern', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      expect(skill.commands).toEqual(['npm test', 'pnpm lint']);
      expect(skill.triggers).toEqual(['fix', 'auth', 'login', 'bug', 'validation'].slice(0, 5));
    });

    it('includes preconditions and steps', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      expect(skill.preconditions).toHaveLength(1);
      expect(skill.preconditions![0]).toContain('Task title/description contains');
      expect(skill.steps).toHaveLength(3);
      expect(skill.steps).toContain('Inspect related files and tests before editing.');
    });

    it('omits patternFiles instruction when patternFiles is empty', () => {
      const noFiles: AutoSkillPattern = { ...samplePattern, patternFiles: [] };
      const skill = buildAutoSkillDefinition(noFiles);
      const fileInstruction = skill.instructions.find((i) => i.includes('Typically modifies files'));
      expect(fileInstruction).toBeUndefined();
    });

    it('sets metrics to zero', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      expect(skill.metrics).toEqual({ passRate: 0, cycleTimeMs: 0, regressionRate: 0 });
    });
  });

  describe('formatAutoSkillMarkdown', () => {
    it('formats skill as markdown with title and description', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      const md = formatAutoSkillMarkdown(skill, { occurrenceCount: 5 });
      expect(md).toContain('# fix-auth-login');
      expect(md).toContain('## Description');
      expect(md).toContain('Auto-generated from 5 repeated task patterns');
    });

    it('includes instructions as list', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      const md = formatAutoSkillMarkdown(skill, { occurrenceCount: 1 });
      expect(md).toContain('## Instructions');
      expect(md).toContain('- ');
    });

    it('includes Commands section when commands exist', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      const md = formatAutoSkillMarkdown(skill, { occurrenceCount: 1 });
      expect(md).toContain('## Commands');
      expect(md).toContain('npm test');
    });

    it('includes Triggers section', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      const md = formatAutoSkillMarkdown(skill, { occurrenceCount: 1 });
      expect(md).toContain('## Triggers');
    });

    it('omits Commands section when commands is empty', () => {
      const noCommands: AutoSkillPattern = { ...samplePattern, patternCommands: [] };
      const skill = buildAutoSkillDefinition(noCommands);
      const md = formatAutoSkillMarkdown(skill, { occurrenceCount: 1 });
      expect(md).toContain('## Instructions');
      expect(md).not.toContain('## Commands');
      expect(md).toContain('## Triggers');
    });

    it('handles skill with undefined triggers (empty Triggers list)', () => {
      const skill = buildAutoSkillDefinition(samplePattern);
      const skillNoTriggers = { ...skill, triggers: undefined };
      const md = formatAutoSkillMarkdown(skillNoTriggers, { occurrenceCount: 1 });
      expect(md).toContain('## Triggers');
      expect(md).toContain('## Instructions');
    });
  });
});
