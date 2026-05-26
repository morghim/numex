/**
 * Unit Tests for Skill Parser
 * Tests skill validation and composition
 */

import { describe, it, expect } from 'vitest';
import { validateSkill, composeSkills } from '../skill-parser';
import { SkillDefinition } from '../../services/skill.service';

describe('Skill Parser', () => {
  describe('validateSkill', () => {
    it('should validate skill with all required fields', () => {
      const skill: SkillDefinition = {
        name: 'Test Skill',
        description: 'A test skill',
        instructions: ['Step 1', 'Step 2'],
      };

      const result = validateSkill(skill);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should add error for missing name', () => {
      const skill: any = {
        description: 'A test skill',
        instructions: ['Step 1'],
      };

      const result = validateSkill(skill);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Skill name is required');
    });

    it('should add error for empty name', () => {
      const skill: SkillDefinition = {
        name: '   ',
        description: 'A test skill',
        instructions: [],
      };

      const result = validateSkill(skill);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Skill name is required');
    });

    it('should add error for missing description', () => {
      const skill: any = {
        name: 'Test Skill',
        instructions: ['Step 1'],
      };

      const result = validateSkill(skill);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Skill description is required');
    });

    it('should add error for empty description', () => {
      const skill: SkillDefinition = {
        name: 'Test Skill',
        description: '   ',
        instructions: [],
      };

      const result = validateSkill(skill);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Skill description is required');
    });

    it('should add warning for missing instructions', () => {
      const skill: SkillDefinition = {
        name: 'Test Skill',
        description: 'A test skill',
        instructions: [],
      };

      const result = validateSkill(skill);

      expect(result.valid).toBe(true); // Still valid
      expect(result.warnings).toContain('Skill has no instructions');
    });

    it('should add warning for empty commands', () => {
      const skill: SkillDefinition = {
        name: 'Test Skill',
        description: 'A test skill',
        instructions: ['Step 1'],
        commands: ['npm install', '', 'npm test'],
      };

      const result = validateSkill(skill);

      expect(result.warnings).toContain('Empty command found');
    });

    it('should add warning for empty scripts', () => {
      const skill: SkillDefinition = {
        name: 'Test Skill',
        description: 'A test skill',
        instructions: ['Step 1'],
        scripts: ['valid-script.sh', '   ', 'another-script.sh'],
      };

      const result = validateSkill(skill);

      expect(result.warnings).toContain('Empty script found');
    });

    it('should return skill in result', () => {
      const skill: SkillDefinition = {
        name: 'Test Skill',
        description: 'A test skill',
        instructions: ['Step 1'],
      };

      const result = validateSkill(skill);

      expect(result.skill).toEqual(skill);
    });

    it('should handle multiple errors', () => {
      const skill: any = {
        instructions: [],
      };

      const result = validateSkill(skill);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(2);
      expect(result.errors).toContain('Skill name is required');
      expect(result.errors).toContain('Skill description is required');
    });

    it('should handle multiple warnings', () => {
      const skill: SkillDefinition = {
        name: 'Test Skill',
        description: 'A test skill',
        instructions: [],
        commands: ['', ''],
        scripts: [''],
      };

      const result = validateSkill(skill);

      expect(result.warnings.length).toBeGreaterThan(1);
    });
  });

  describe('composeSkills', () => {
    it('should throw error for empty skills array', () => {
      expect(() => composeSkills([])).toThrow('Cannot compose empty skills array');
    });

    it('should return single skill unchanged', () => {
      const skill: SkillDefinition = {
        name: 'Test Skill',
        description: 'A test skill',
        instructions: ['Step 1'],
      };

      const result = composeSkills([skill]);

      expect(result).toEqual(skill);
    });

    it('should compose two skills', () => {
      const skill1: SkillDefinition = {
        name: 'Skill 1',
        description: 'First skill',
        instructions: ['Step 1', 'Step 2'],
      };

      const skill2: SkillDefinition = {
        name: 'Skill 2',
        description: 'Second skill',
        instructions: ['Step 3', 'Step 4'],
      };

      const result = composeSkills([skill1, skill2]);

      expect(result.name).toBe('Skill 1 + Skill 2');
      expect(result.description).toBe('First skill\n\nSecond skill');
      expect(result.instructions).toEqual(['Step 1', 'Step 2', 'Step 3', 'Step 4']);
    });

    it('should merge commands from multiple skills', () => {
      const skill1: SkillDefinition = {
        name: 'Skill 1',
        description: 'First skill',
        instructions: ['Step 1'],
        commands: ['npm install', 'npm test'],
      };

      const skill2: SkillDefinition = {
        name: 'Skill 2',
        description: 'Second skill',
        instructions: ['Step 2'],
        commands: ['npm build', 'npm deploy'],
      };

      const result = composeSkills([skill1, skill2]);

      expect(result.commands).toEqual([
        'npm install',
        'npm test',
        'npm build',
        'npm deploy',
      ]);
    });

    it('should merge scripts from multiple skills', () => {
      const skill1: SkillDefinition = {
        name: 'Skill 1',
        description: 'First skill',
        instructions: ['Step 1'],
        scripts: ['script1.sh', 'script2.sh'],
      };

      const skill2: SkillDefinition = {
        name: 'Skill 2',
        description: 'Second skill',
        instructions: ['Step 2'],
        scripts: ['script3.sh'],
      };

      const result = composeSkills([skill1, skill2]);

      expect(result.scripts).toEqual(['script1.sh', 'script2.sh', 'script3.sh']);
    });

    it('should merge triggers from multiple skills', () => {
      const skill1: SkillDefinition = {
        name: 'Skill 1',
        description: 'First skill',
        instructions: ['Step 1'],
        triggers: ['on_push', 'on_pr'],
      };

      const skill2: SkillDefinition = {
        name: 'Skill 2',
        description: 'Second skill',
        instructions: ['Step 2'],
        triggers: ['on_issue'],
      };

      const result = composeSkills([skill1, skill2]);

      expect(result.triggers).toEqual(['on_push', 'on_pr', 'on_issue']);
    });

    it('should deduplicate triggers when composing skills with overlapping triggers', () => {
      const skill1: SkillDefinition = {
        name: 'A',
        description: 'A',
        instructions: ['i1'],
        triggers: ['t1', 't2'],
      };
      const skill2: SkillDefinition = {
        name: 'B',
        description: 'B',
        instructions: ['i2'],
        triggers: ['t2', 't3'],
      };
      const result = composeSkills([skill1, skill2]);
      expect(result.triggers).toBeDefined();
      expect(result.triggers!.sort()).toEqual(['t1', 't2', 't3']);
    });

    it('should remove duplicate instructions', () => {
      const skill1: SkillDefinition = {
        name: 'Skill 1',
        description: 'First skill',
        instructions: ['Step 1', 'Step 2', 'Common Step'],
      };

      const skill2: SkillDefinition = {
        name: 'Skill 2',
        description: 'Second skill',
        instructions: ['Common Step', 'Step 3'],
      };

      const result = composeSkills([skill1, skill2]);

      expect(result.instructions).toEqual(['Step 1', 'Step 2', 'Common Step', 'Step 3']);
      expect(result.instructions.filter((s) => s === 'Common Step')).toHaveLength(1);
    });

    it('should deduplicate scripts and triggers via Set', () => {
      const skill1: SkillDefinition = {
        name: 'Skill 1',
        description: 'First',
        instructions: ['Step 1'],
        scripts: ['a.sh', 'a.sh'],
        triggers: ['push', 'push'],
      };
      const skill2: SkillDefinition = {
        name: 'Skill 2',
        description: 'Second',
        instructions: ['Step 2'],
        scripts: ['a.sh'],
        triggers: ['push'],
      };
      const result = composeSkills([skill1, skill2]);
      expect(result.scripts).toEqual(['a.sh']);
      expect(result.triggers).toEqual(['push']);
    });

    it('should remove duplicate commands', () => {
      const skill1: SkillDefinition = {
        name: 'Skill 1',
        description: 'First skill',
        instructions: ['Step 1'],
        commands: ['npm install', 'npm test'],
      };

      const skill2: SkillDefinition = {
        name: 'Skill 2',
        description: 'Second skill',
        instructions: ['Step 2'],
        commands: ['npm test', 'npm build'],
      };

      const result = composeSkills([skill1, skill2]);

      expect(result.commands).toEqual(['npm install', 'npm test', 'npm build']);
    });

    it('should deduplicate and normalize empty commands, scripts, triggers via Set', () => {
      const skill1: SkillDefinition = {
        name: 'A',
        description: 'A',
        instructions: ['i1'],
      };
      const skill2: SkillDefinition = {
        name: 'B',
        description: 'B',
        instructions: ['i2'],
      };
      const result = composeSkills([skill1, skill2]);
      expect(result.instructions).toEqual(['i1', 'i2']);
      expect(result.commands).toEqual([]);
      expect(result.scripts).toEqual([]);
      expect(result.triggers).toEqual([]);
    });

    it('should deduplicate duplicate commands and triggers via Set', () => {
      const skill1: SkillDefinition = {
        name: 'S1',
        description: 'First',
        instructions: ['i1'],
        commands: ['lint', 'test'],
        triggers: ['push', 'pr'],
      };
      const skill2: SkillDefinition = {
        name: 'S2',
        description: 'Second',
        instructions: ['i2'],
        commands: ['test', 'build'],
        triggers: ['pr', 'issue'],
      };
      const result = composeSkills([skill1, skill2]);
      expect(result.commands).toEqual(['lint', 'test', 'build']);
      expect(result.triggers).toEqual(['push', 'pr', 'issue']);
    });

    it('should handle skills with missing optional fields', () => {
      const skill1: SkillDefinition = {
        name: 'Skill 1',
        description: 'First skill',
        instructions: ['Step 1'],
      };

      const skill2: SkillDefinition = {
        name: 'Skill 2',
        description: 'Second skill',
        instructions: ['Step 2'],
        commands: ['npm test'],
      };

      const result = composeSkills([skill1, skill2]);

      expect(result.commands).toEqual(['npm test']);
      expect(result.scripts).toEqual([]);
      expect(result.triggers).toEqual([]);
    });

    it('should compose three skills', () => {
      const skills: SkillDefinition[] = [
        {
          name: 'Skill 1',
          description: 'First',
          instructions: ['Step 1'],
        },
        {
          name: 'Skill 2',
          description: 'Second',
          instructions: ['Step 2'],
        },
        {
          name: 'Skill 3',
          description: 'Third',
          instructions: ['Step 3'],
        },
      ];

      const result = composeSkills(skills);

      expect(result.name).toBe('Skill 1 + Skill 2 + Skill 3');
      expect(result.description).toBe('First\n\nSecond\n\nThird');
      expect(result.instructions).toEqual(['Step 1', 'Step 2', 'Step 3']);
    });

    it('should handle empty arrays in skills', () => {
      const skill1: SkillDefinition = {
        name: 'Skill 1',
        description: 'First skill',
        instructions: [],
        commands: [],
        scripts: [],
        triggers: [],
      };

      const skill2: SkillDefinition = {
        name: 'Skill 2',
        description: 'Second skill',
        instructions: ['Step 1'],
        commands: ['npm test'],
      };

      const result = composeSkills([skill1, skill2]);

      expect(result.instructions).toEqual(['Step 1']);
      expect(result.commands).toEqual(['npm test']);
    });
  });
});
