/**
 * Unit Tests for AgentRepository
 * Tests database operations for agents
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { createTestProject } from '../../../__tests__/helpers/test-fixtures';
import { AgentRepository, CreateAgentInput } from '../agent.repository';

describe('AgentRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let agentRepo: AgentRepository;
  let projectId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('agent-repo-test');
    testDb = new TestDatabase(testWorkspace, 'agent-repo');
    const dbManager = await testDb.initialize();
    agentRepo = new AgentRepository(dbManager);

    const project = createTestProject(dbManager, { workspacePath: testWorkspace });
    projectId = project.id;
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('create', () => {
    it('should create agent with required fields', () => {
      const input: CreateAgentInput = {
        projectId,
        type: 'main',
        name: 'Main Agent',
        capabilities: { coding: true, review: true },
        specializations: ['typescript', 'react'],
        filePatterns: ['src/**/*.ts'],
        fileMappings: [],
        labels: ['main'],
        promptConfig: { temperature: 0.7 },
        limitsConfig: { maxTokens: 4000 },
      };

      const agent = agentRepo.create(input);

      expect(agent.id).toBeDefined();
      expect(agent.projectId).toBe(projectId);
      expect(agent.type).toBe('main');
      expect(agent.name).toBe('Main Agent');
      expect(agent.enabled).toBe(true);
      expect(agent.capabilities).toEqual({ coding: true, review: true });
      expect(agent.specializations).toEqual(['typescript', 'react']);
      expect(agent.createdAt).toBeInstanceOf(Date);
    });

    it('should create agent with custom ID', () => {
      const input: CreateAgentInput = {
        id: 'custom-agent-id',
        projectId,
        type: 'subagent',
        name: 'Research Agent',
        capabilities: { research: true },
        specializations: ['investigation'],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        limitsConfig: {},
      };

      const agent = agentRepo.create(input);

      expect(agent.id).toBe('custom-agent-id');
    });

    it('should create disabled agent', () => {
      const input: CreateAgentInput = {
        projectId,
        type: 'main',
        name: 'Disabled Agent',
        enabled: false,
        capabilities: {},
        specializations: [],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        limitsConfig: {},
      };

      const agent = agentRepo.create(input);

      expect(agent.enabled).toBe(false);
    });

    it('should handle validation config', () => {
      const input: CreateAgentInput = {
        projectId,
        type: 'main',
        name: 'Validator Agent',
        capabilities: {},
        specializations: [],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        validationConfig: { strict: true, rules: ['rule1', 'rule2'] },
        limitsConfig: {},
      };

      const agent = agentRepo.create(input);

      expect(agent.validationConfig).toEqual({ strict: true, rules: ['rule1', 'rule2'] });
    });
  });

  describe('getById', () => {
    it('should find agent by ID', () => {
      const created = agentRepo.create({
        projectId,
        type: 'main',
        name: 'Test Agent',
        capabilities: {},
        specializations: [],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        limitsConfig: {},
      });

      const found = agentRepo.getById(created.id);

      expect(found).not.toBeNull();
      expect(found?.id).toBe(created.id);
      expect(found?.name).toBe('Test Agent');
    });

    it('should return null for non-existent agent', () => {
      const found = agentRepo.getById('non-existent');
      expect(found).toBeNull();
    });
  });

  describe('getByProject', () => {
    it('should find all agents for project', () => {
      agentRepo.create({
        projectId,
        type: 'main',
        name: 'Agent 1',
        capabilities: {},
        specializations: [],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        limitsConfig: {},
      });

      agentRepo.create({
        projectId,
        type: 'subagent',
        name: 'Agent 2',
        capabilities: {},
        specializations: [],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        limitsConfig: {},
      });

      const agents = agentRepo.getByProject(projectId);

      expect(agents).toHaveLength(2);
      expect(agents.every((a) => a.projectId === projectId)).toBe(true);
    });

    it('should return empty array for project with no agents', () => {
      const agents = agentRepo.getByProject('other-project');
      expect(agents).toHaveLength(0);
    });
  });

  describe('getByProjectAndType', () => {
    it('should find agents by project and type', () => {
      agentRepo.create({
        projectId,
        type: 'main',
        name: 'Main Agent 1',
        capabilities: {},
        specializations: [],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        limitsConfig: {},
      });

      agentRepo.create({
        projectId,
        type: 'subagent',
        name: 'Subagent 1',
        capabilities: {},
        specializations: [],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        limitsConfig: {},
      });

      const mainAgent = agentRepo.getByProjectAndType(projectId, 'main');

      expect(mainAgent).not.toBeNull();
      expect(mainAgent?.type).toBe('main');
    });
  });

  describe('update', () => {
    it('should update agent fields', () => {
      const agent = agentRepo.create({
        projectId,
        type: 'main',
        name: 'Original Name',
        capabilities: {},
        specializations: [],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        limitsConfig: {},
      });

      const updated = agentRepo.update(agent.id, {
        name: 'Updated Name',
        description: 'New description',
        specializations: ['python', 'django'],
      });

      expect(updated).not.toBeNull();
      expect(updated?.name).toBe('Updated Name');
      expect(updated?.description).toBe('New description');
      expect(updated?.specializations).toEqual(['python', 'django']);
    });

    it('should return null for non-existent agent', () => {
      const result = agentRepo.update('non-existent', { name: 'Test' });
      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete agent', () => {
      const agent = agentRepo.create({
        projectId,
        type: 'main',
        name: 'Delete Me',
        capabilities: {},
        specializations: [],
        filePatterns: [],
        fileMappings: [],
        labels: [],
        promptConfig: {},
        limitsConfig: {},
      });

      const success = agentRepo.delete(agent.id);
      expect(success).toBe(true);

      const found = agentRepo.getById(agent.id);
      expect(found).toBeNull();
    });

    it('should return false for non-existent agent', () => {
      const result = agentRepo.delete('non-existent');
      expect(result).toBe(false);
    });
  });
});
