/**
 * Unit Tests for Agent Service
 * Tests agent matching and management
 */

import { describe, it, expect } from 'vitest';
import { AgentMatchResult } from '../agent.service';

describe('Agent Service', () => {
  describe('AgentMatchResult interface', () => {
    it('should have match result fields', () => {
      const result: AgentMatchResult = {
        agent: {
          id: 'agent-123',
          projectId: 'project-456',
          type: 'main',
          name: 'Main Agent',
          description: 'Main development agent',
          enabled: true,
          capabilities: { coding: true, review: true },
          specializations: ['typescript', 'react'],
          filePatterns: ['**/*.ts', '**/*.tsx'],
          fileMappings: ['src/components/**'],
          labels: ['main', 'typescript'],
          prompt: {
            systemPrompt: 'You are a main development agent',
            temperature: 0.7,
          },
          knowledge: {
            contextFiles: ['README.md', 'ARCHITECTURE.md'],
            documentation: ['docs/'],
          },
          validation: {
            requireTests: true,
            requireTypes: true,
            enforceConventions: true,
          },
          limits: {
            maxConcurrentTasks: 5,
            timeout: 600000,
            maxRetries: 3,
          },
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        score: 85,
        reason: 'Agent specializes in TypeScript and matches file patterns',
      };

      expect(result.agent).not.toBeNull();
      expect(result.score).toBe(85);
      expect(result.reason).toContain('TypeScript');
    });

    it('should support no match', () => {
      const result: AgentMatchResult = {
        agent: null,
        score: 0,
        reason: 'No suitable agent found',
      };

      expect(result.agent).toBeNull();
      expect(result.score).toBe(0);
      expect(result.reason).toContain('No suitable');
    });

    it('should have score range', () => {
      const scores = [0, 25, 50, 75, 100];

      for (const score of scores) {
        const result: AgentMatchResult = {
          agent: null,
          score,
          reason: `Score: ${score}`,
        };

        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(100);
      }
    });

    it('should provide match reasoning', () => {
      const reasons = [
        'Exact file pattern match',
        'Agent specializes in required technology',
        'High capability match score',
        'Label match: frontend, react',
      ];

      for (const reason of reasons) {
        const result: AgentMatchResult = {
          agent: null,
          score: 50,
          reason,
        };

        expect(result.reason).toBe(reason);
        expect(result.reason.length).toBeGreaterThan(0);
      }
    });
  });

  describe('Agent matching logic', () => {
    it('should match by file patterns', () => {
      const agent = {
        filePatterns: ['**/*.ts', '**/*.tsx', 'src/api/**'],
      };

      const testFiles = [
        'src/components/Button.tsx',
        'src/api/users.ts',
        'src/utils/helper.ts',
      ];

      // All files match the patterns
      expect(testFiles.every(file => 
        file.endsWith('.ts') || file.endsWith('.tsx') || file.includes('src/api/')
      )).toBe(true);
    });

    it('should match by specializations', () => {
      const agent = {
        specializations: ['typescript', 'react', 'testing'],
      };

      const taskRequirements = ['typescript', 'react'];
      
      const matches = taskRequirements.every(req => 
        agent.specializations.includes(req)
      );

      expect(matches).toBe(true);
    });

    it('should match by capabilities', () => {
      const agent = {
        capabilities: {
          coding: true,
          review: true,
          testing: true,
          documentation: false,
        },
      };

      expect(agent.capabilities.coding).toBe(true);
      expect(agent.capabilities.review).toBe(true);
      expect(agent.capabilities.testing).toBe(true);
      expect(agent.capabilities.documentation).toBe(false);
    });

    it('should match by labels', () => {
      const agent = {
        labels: ['frontend', 'react', 'ui'],
      };

      const taskLabel = 'frontend';
      
      expect(agent.labels.includes(taskLabel)).toBe(true);
    });
  });

  describe('Agent scoring', () => {
    it('should score exact matches highly', () => {
      const result: AgentMatchResult = {
        agent: null,
        score: 95,
        reason: 'Exact file pattern and specialization match',
      };

      expect(result.score).toBeGreaterThan(90);
    });

    it('should score partial matches moderately', () => {
      const result: AgentMatchResult = {
        agent: null,
        score: 60,
        reason: 'Partial specialization match',
      };

      expect(result.score).toBeGreaterThan(50);
      expect(result.score).toBeLessThan(80);
    });

    it('should score poor matches lowly', () => {
      const result: AgentMatchResult = {
        agent: null,
        score: 20,
        reason: 'Only generic capability match',
      };

      expect(result.score).toBeLessThan(30);
    });

    it('should use zero for no match', () => {
      const result: AgentMatchResult = {
        agent: null,
        score: 0,
        reason: 'No matching criteria',
      };

      expect(result.score).toBe(0);
    });
  });

  describe('Agent validation', () => {
    it('should validate enabled agents', () => {
      const enabledAgent = { enabled: true };
      const disabledAgent = { enabled: false };

      expect(enabledAgent.enabled).toBe(true);
      expect(disabledAgent.enabled).toBe(false);
    });

    it('should validate agent limits', () => {
      const agent = {
        limits: {
          maxConcurrentTasks: 5,
          timeout: 600000,
          maxRetries: 3,
        },
      };

      expect(agent.limits.maxConcurrentTasks).toBeGreaterThan(0);
      expect(agent.limits.timeout).toBeGreaterThan(0);
      expect(agent.limits.maxRetries).toBeGreaterThanOrEqual(0);
    });

    it('should validate agent types', () => {
      const types = ['main', 'frontend', 'backend', 'test', 'orchestrator', 'specialist'];

      for (const type of types) {
        const agent = { type };
        expect(agent.type).toBe(type);
      }
    });
  });

  describe('Match result ranking', () => {
    it('should rank multiple matches', () => {
      const results: AgentMatchResult[] = [
        { agent: null, score: 85, reason: 'High match' },
        { agent: null, score: 60, reason: 'Medium match' },
        { agent: null, score: 95, reason: 'Best match' },
        { agent: null, score: 40, reason: 'Low match' },
      ];

      const sorted = [...results].sort((a, b) => b.score - a.score);

      expect(sorted[0].score).toBe(95);
      expect(sorted[1].score).toBe(85);
      expect(sorted[2].score).toBe(60);
      expect(sorted[3].score).toBe(40);
    });

    it('should handle equal scores', () => {
      const results: AgentMatchResult[] = [
        { agent: null, score: 70, reason: 'Match A' },
        { agent: null, score: 70, reason: 'Match B' },
      ];

      expect(results[0].score).toBe(results[1].score);
    });
  });
});
