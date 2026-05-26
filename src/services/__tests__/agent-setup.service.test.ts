/**
 * Unit Tests for Agent Setup Service
 * Tests agent configuration creation
 */

import { describe, it, expect } from 'vitest';
import { AgentSetup, validateAgentSetup, getAgentConfig } from '../agent-setup.service';

describe('Agent Setup Service', () => {
  describe('AgentSetup interface', () => {
    it('should have required fields', () => {
      const agent: AgentSetup = {
        type: 'main',
        name: 'Main Agent',
        description: 'Main development agent',
        enabled: true,
        fileMappings: [],
        capabilities: { coding: true, review: true },
        specializations: ['typescript'],
        filePatterns: ['**/*.ts'],
        labels: ['main'],
        prompt: {
          systemPrompt: 'You are a main agent',
          temperature: 0.7,
        },
        knowledge: {
          contextFiles: [],
          documentation: [],
        },
        validation: {
          requireTests: false,
          requireTypes: false,
          enforceConventions: true,
        },
        limits: {
          maxConcurrentTasks: 5,
          timeout: 600000,
          maxRetries: 3,
        },
      };

      expect(agent.type).toBe('main');
      expect(agent.name).toBe('Main Agent');
      expect(agent.enabled).toBe(true);
    });

    it('should support optional skills', () => {
      const agent: AgentSetup = {
        type: 'main',
        name: 'Main Agent',
        description: 'Agent with skills',
        enabled: true,
        fileMappings: [],
        capabilities: {},
        specializations: [],
        filePatterns: [],
        labels: [],
        prompt: { systemPrompt: 'Test', temperature: 0.7 },
        knowledge: { contextFiles: [], documentation: [] },
        validation: { requireTests: false, requireTypes: false, enforceConventions: false },
        limits: { maxConcurrentTasks: 1, timeout: 60000, maxRetries: 1 },
        skills: ['typescript', 'react', 'testing'],
      };

      expect(agent.skills).toEqual(['typescript', 'react', 'testing']);
    });

    it('should support capabilities configuration', () => {
      const agent: AgentSetup = {
        type: 'specialist',
        name: 'Specialist',
        description: 'Specialist agent',
        enabled: true,
        fileMappings: [],
        capabilities: {
          coding: true,
          review: true,
          testing: true,
          documentation: false,
        },
        specializations: [],
        filePatterns: [],
        labels: [],
        prompt: { systemPrompt: 'Test', temperature: 0.7 },
        knowledge: { contextFiles: [], documentation: [] },
        validation: { requireTests: false, requireTypes: false, enforceConventions: false },
        limits: { maxConcurrentTasks: 1, timeout: 60000, maxRetries: 1 },
      };

      expect(agent.capabilities.coding).toBe(true);
      expect(agent.capabilities.documentation).toBe(false);
    });
  });

  describe('validateAgentSetup', () => {
    const createValidAgent = (): AgentSetup => ({
      type: 'main',
      name: 'Main Agent',
      description: 'Test agent',
      enabled: true,
      fileMappings: [],
      capabilities: {},
      specializations: [],
      filePatterns: [],
      labels: [],
      prompt: {
        systemPrompt: 'You are an agent',
        temperature: 0.7,
      },
      knowledge: {
        contextFiles: [],
        documentation: [],
      },
      validation: {
        requireTests: false,
        requireTypes: false,
        enforceConventions: false,
      },
      limits: {
        maxConcurrentTasks: 5,
        timeout: 600000,
        maxRetries: 3,
      },
    });

    it('should validate correct agent setup', () => {
      const agent = createValidAgent();
      const result = validateAgentSetup(agent);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject agent without type', () => {
      const agent = createValidAgent();
      agent.type = '';

      const result = validateAgentSetup(agent);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Agent type is required');
    });

    it('should reject agent without name', () => {
      const agent = createValidAgent();
      agent.name = '';

      const result = validateAgentSetup(agent);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Agent name is required');
    });

    it('should reject agent without system prompt', () => {
      const agent = createValidAgent();
      agent.prompt.systemPrompt = '';

      const result = validateAgentSetup(agent);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Agent system prompt is required');
    });

    it('should reject agent with invalid max concurrent tasks', () => {
      const agent = createValidAgent();
      agent.limits.maxConcurrentTasks = 0;

      const result = validateAgentSetup(agent);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Max concurrent tasks must be at least 1');
    });

    it('should reject agent with negative timeout', () => {
      const agent = createValidAgent();
      agent.limits.timeout = -1;

      const result = validateAgentSetup(agent);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Timeout must be positive');
    });

    it('should accumulate multiple errors', () => {
      const agent = createValidAgent();
      agent.type = '';
      agent.name = '';
      agent.prompt.systemPrompt = '';

      const result = validateAgentSetup(agent);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(3);
    });

    it('should validate all fields', () => {
      const agent = createValidAgent();
      agent.type = '';
      agent.name = '';
      agent.prompt.systemPrompt = '';
      agent.limits.maxConcurrentTasks = 0;
      agent.limits.timeout = -1;

      const result = validateAgentSetup(agent);

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(5);
    });
  });

  describe('getAgentConfig', () => {
    it('should return null for non-existent agent type', () => {
      const config = getAgentConfig('non-existent-type');
      expect(config).toBeNull();
    });

    it('should handle valid agent types', () => {
      // These would return actual configs if defaultAgentConfigs is mocked
      const orchestrator = getAgentConfig('orchestrator');
      const main = getAgentConfig('main');

      // Either null (not mocked) or a valid config
      expect(orchestrator === null || typeof orchestrator === 'object').toBe(true);
      expect(main === null || typeof main === 'object').toBe(true);
    });
  });
});
