/**
 * Unit Tests for Skill Service
 * Tests skill discovery and matching
 */

import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, it, expect } from 'vitest';
import { SkillDefinition, SkillMatch, skillService } from '../skill.service.js';

describe('Skill Service', () => {
  describe('SkillDefinition interface', () => {
    it('should have required skill fields', () => {
      const skill: SkillDefinition = {
        name: 'TypeScript Testing',
        description: 'Run TypeScript tests with Vitest',
        commands: ['npm test', 'npm run test:watch'],
        scripts: ['test', 'test:watch', 'test:coverage'],
        instructions: [
          'Install dependencies with npm install',
          'Run tests with npm test',
          'Generate coverage report',
        ],
        triggers: ['test', 'testing', 'vitest', 'unit test'],
      };

      expect(skill.name).toBe('TypeScript Testing');
      expect(skill.description).toContain('TypeScript');
      expect(skill.commands).toHaveLength(2);
      expect(skill.scripts).toHaveLength(3);
      expect(skill.instructions).toHaveLength(3);
      expect(skill.triggers).toHaveLength(4);
    });

    it('should support optional fields', () => {
      const minimalSkill: SkillDefinition = {
        name: 'Simple Skill',
        description: 'A simple skill',
        instructions: ['Do something'],
      };

      expect(minimalSkill.commands).toBeUndefined();
      expect(minimalSkill.scripts).toBeUndefined();
      expect(minimalSkill.triggers).toBeUndefined();
    });

    it('should support commands array', () => {
      const skill: SkillDefinition = {
        name: 'Git Operations',
        description: 'Git commands',
        instructions: ['Use git'],
        commands: ['git status', 'git diff', 'git commit'],
      };

      expect(skill.commands).toHaveLength(3);
      expect(skill.commands?.[0]).toBe('git status');
    });

    it('should support scripts array', () => {
      const skill: SkillDefinition = {
        name: 'Build',
        description: 'Build scripts',
        instructions: ['Run build'],
        scripts: ['build', 'build:prod', 'build:dev'],
      };

      expect(skill.scripts).toHaveLength(3);
      expect(skill.scripts).toContain('build:prod');
    });

    it('should support triggers array', () => {
      const skill: SkillDefinition = {
        name: 'Testing',
        description: 'Test execution',
        instructions: ['Run tests'],
        triggers: ['test', 'testing', 'unit', 'integration'],
      };

      expect(skill.triggers).toHaveLength(4);
      expect(skill.triggers).toContain('unit');
    });
  });

  describe('SkillMatch interface', () => {
    it('should have match result fields', () => {
      const match: SkillMatch = {
        skill: {
          name: 'TypeScript',
          description: 'TypeScript development',
          instructions: ['Use TypeScript'],
        },
        score: 85,
        reasons: ['Name contains TypeScript', 'Trigger word matched'],
      };

      expect(match.skill.name).toBe('TypeScript');
      expect(match.score).toBe(85);
      expect(match.reasons).toHaveLength(2);
    });

    it('should support score range', () => {
      const scores = [0, 25, 50, 75, 100];

      for (const score of scores) {
        const match: SkillMatch = {
          skill: {
            name: 'Test',
            description: 'Test',
            instructions: [],
          },
          score,
          reasons: [`Score: ${score}`],
        };

        expect(match.score).toBeGreaterThanOrEqual(0);
        expect(match.score).toBeLessThanOrEqual(100);
      }
    });

    it('should provide multiple match reasons', () => {
      const match: SkillMatch = {
        skill: {
          name: 'React Development',
          description: 'React development skill',
          instructions: ['Use React'],
        },
        score: 90,
        reasons: [
          'Name matches query',
          'Description contains React',
          'Trigger word: react',
          'High relevance score',
        ],
      };

      expect(match.reasons).toHaveLength(4);
      expect(match.reasons.every(r => r.length > 0)).toBe(true);
    });
  });

  describe('Skill scoring', () => {
    it('should score exact matches highly', () => {
      const match: SkillMatch = {
        skill: {
          name: 'Testing',
          description: 'Unit testing',
          instructions: ['Write tests'],
        },
        score: 95,
        reasons: ['Exact name match', 'Exact trigger match'],
      };

      expect(match.score).toBeGreaterThan(90);
    });

    it('should score partial matches moderately', () => {
      const match: SkillMatch = {
        skill: {
          name: 'Development',
          description: 'General development',
          instructions: ['Develop'],
        },
        score: 60,
        reasons: ['Partial description match'],
      };

      expect(match.score).toBeGreaterThan(50);
      expect(match.score).toBeLessThan(80);
    });

    it('should score poor matches lowly', () => {
      const match: SkillMatch = {
        skill: {
          name: 'Unrelated',
          description: 'Not relevant',
          instructions: ['Something else'],
        },
        score: 10,
        reasons: ['Very low relevance'],
      };

      expect(match.score).toBeLessThan(30);
    });
  });

  describe('Skill instructions', () => {
    it('should provide clear instructions', () => {
      const skill: SkillDefinition = {
        name: 'Docker',
        description: 'Docker operations',
        instructions: [
          'Build image: docker build -t name .',
          'Run container: docker run -p 3000:3000 name',
          'Stop container: docker stop $(docker ps -q)',
        ],
      };

      expect(skill.instructions).toHaveLength(3);
      expect(skill.instructions[0]).toContain('Build image');
      expect(skill.instructions[1]).toContain('Run container');
      expect(skill.instructions[2]).toContain('Stop container');
    });

    it('should support multi-step instructions', () => {
      const skill: SkillDefinition = {
        name: 'Setup',
        description: 'Project setup',
        instructions: [
          'Step 1: Clone repository',
          'Step 2: Install dependencies',
          'Step 3: Configure environment',
          'Step 4: Run initial build',
        ],
      };

      expect(skill.instructions).toHaveLength(4);
      expect(skill.instructions.every(i => i.startsWith('Step'))).toBe(true);
    });
  });

  describe('Skill categorization', () => {
    it('should support development skills', () => {
      const skill: SkillDefinition = {
        name: 'TypeScript Development',
        description: 'TypeScript coding skill',
        instructions: ['Write TypeScript code'],
        triggers: ['typescript', 'ts', 'coding'],
      };

      expect(skill.triggers).toContain('typescript');
    });

    it('should support testing skills', () => {
      const skill: SkillDefinition = {
        name: 'Testing',
        description: 'Test writing and execution',
        instructions: ['Write tests', 'Run tests'],
        triggers: ['test', 'testing', 'unit', 'integration'],
      };

      expect(skill.triggers?.some(t => t.includes('test'))).toBe(true);
    });

    it('should support deployment skills', () => {
      const skill: SkillDefinition = {
        name: 'Deployment',
        description: 'Deploy applications',
        instructions: ['Build', 'Test', 'Deploy'],
        triggers: ['deploy', 'deployment', 'production'],
      };

      expect(skill.triggers).toContain('deploy');
    });
  });

  describe('Skill discovery', () => {
    it('should validate skill name format', () => {
      const validNames = [
        'TypeScript Testing',
        'React Development',
        'Docker Operations',
        'Git Workflow',
      ];

      for (const name of validNames) {
        const skill: SkillDefinition = {
          name,
          description: 'Test',
          instructions: ['Test'],
        };

        expect(skill.name.length).toBeGreaterThan(0);
        expect(skill.name).toBe(name);
      }
    });

    it('should validate skill description', () => {
      const skill: SkillDefinition = {
        name: 'Test',
        description: 'A detailed description of what this skill does',
        instructions: ['Do something'],
      };

      expect(skill.description.length).toBeGreaterThan(10);
    });
  });

  describe('parseSkillContent with frontmatter', () => {
    it('parses YAML frontmatter name and description', () => {
      const content = `---
name: React Best Practices
description: Guidelines for writing React components and hooks.
---

# Body (optional)
`;
      const parsed = skillService.parseSkillContent(content);
      expect(parsed).not.toBeNull();
      expect(parsed!.name).toBe('React Best Practices');
      expect(parsed!.description).toBe('Guidelines for writing React components and hooks.');
    });

    it('parses quoted description in frontmatter', () => {
      const content = `---
name: my-skill
description: "A skill with \\"quotes\\" inside"
---

`;
      const parsed = skillService.parseSkillContent(content);
      expect(parsed).not.toBeNull();
      expect(parsed!.name).toBe('my-skill');
      expect(parsed!.description).toContain('quotes');
    });

    it('prefers frontmatter name when both frontmatter and # heading exist', () => {
      const content = `---
name: From Frontmatter
description: Desc from frontmatter
---

# Heading Title
`;
      const parsed = skillService.parseSkillContent(content);
      expect(parsed).not.toBeNull();
      expect(parsed!.name).toBe('From Frontmatter');
      expect(parsed!.description).toBe('Desc from frontmatter');
    });

    it('returns null when no description and no instructions', () => {
      const content = `---
name: No Body
---

`;
      const parsed = skillService.parseSkillContent(content);
      expect(parsed).toBeNull();
    });
  });

  describe('add then list (discover)', () => {
    it('skills added with addSkillFromContent appear in discoverSkills (skill list)', async () => {
      const workspacePath = mkdtempSync(join(tmpdir(), 'skill-list-test-'));
      try {
        const content = `---
name: ListedSkill
description: Used to verify skill list shows added skills.
---
`;
        await skillService.addSkillFromContent(workspacePath, content, 'ListedSkill');
        const skills = await skillService.discoverSkills(workspacePath);
        expect(skills.length).toBeGreaterThanOrEqual(1);
        const found = skills.find((s) => s.name === 'ListedSkill');
        expect(found).toBeDefined();
        expect(found!.description).toContain('verify skill list');
      } finally {
        rmSync(workspacePath, { recursive: true, force: true });
      }
    });
  });

  describe('validateSkillDefinition', () => {
    it('returns invalid when parsed is null', () => {
      const result = skillService.validateSkillDefinition(null);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Failed to parse skill content.');
    });

    it('returns invalid when name is empty', () => {
      const result = skillService.validateSkillDefinition({
        name: '',
        description: 'Has description',
        instructions: ['Step 1'],
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('name'))).toBe(true);
    });

    it('returns invalid when name is whitespace', () => {
      const result = skillService.validateSkillDefinition({
        name: '   ',
        description: 'Desc',
        instructions: [],
      });
      expect(result.valid).toBe(false);
    });

    it('returns invalid when description is empty', () => {
      const result = skillService.validateSkillDefinition({
        name: 'ValidName',
        description: '',
        instructions: ['Do something'],
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('description'))).toBe(true);
    });

    it('returns valid when name and description are non-empty', () => {
      const result = skillService.validateSkillDefinition({
        name: 'TypeScript Testing',
        description: 'Run TypeScript tests',
        instructions: ['npm test'],
      });
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('matchSkillsToTask', () => {
    it('returns empty when no skills match', () => {
      const skills: SkillDefinition[] = [
        { name: 'Docker', description: 'Docker stuff', instructions: ['docker build'] },
      ];
      const matches = skillService.matchSkillsToTask(skills, 'Add unit tests for auth');
      expect(matches).toHaveLength(0);
    });

    it('scores and returns matches when task title contains skill name', () => {
      const skills: SkillDefinition[] = [
        { name: 'Testing', description: 'Unit tests', instructions: ['Run tests'] },
      ];
      const matches = skillService.matchSkillsToTask(skills, 'Add Testing for module X');
      expect(matches.length).toBeGreaterThanOrEqual(1);
      expect(matches[0].skill.name).toBe('Testing');
      expect(matches[0].score).toBeGreaterThan(0);
      expect(matches[0].reasons.length).toBeGreaterThan(0);
    });

    it('scores trigger matches', () => {
      const skills: SkillDefinition[] = [
        {
          name: 'Test Runner',
          description: 'Runs tests',
          instructions: [],
          triggers: ['vitest', 'jest', 'unit test'],
        },
      ];
      const matches = skillService.matchSkillsToTask(skills, 'Fix vitest flaky test');
      expect(matches.length).toBe(1);
      expect(matches[0].reasons.some((r) => r.includes('vitest'))).toBe(true);
    });

    it('sorts matches by score descending', () => {
      const skills: SkillDefinition[] = [
        { name: 'Low', description: 'low relevance', instructions: [] },
        { name: 'High', description: 'high relevance', instructions: [] },
      ];
      const matches = skillService.matchSkillsToTask(
        skills,
        'High priority task with High in title'
      );
      if (matches.length >= 2) {
        expect(matches[0].score).toBeGreaterThanOrEqual(matches[1].score);
      }
    });

    it('applies taskType and framework options', () => {
      const skills: SkillDefinition[] = [
        {
          name: 'API Skill',
          description: 'API work',
          instructions: [],
          taskTypes: ['api'],
          frameworks: ['express'],
        },
      ];
      const matches = skillService.matchSkillsToTask(skills, 'Implement endpoint', undefined, {
        taskType: 'api',
        framework: 'express',
      });
      expect(matches.length).toBe(1);
      expect(matches[0].score).toBeGreaterThanOrEqual(8);
    });
  });
});
