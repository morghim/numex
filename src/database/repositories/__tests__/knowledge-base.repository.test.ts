/**
 * Unit Tests for KnowledgeBaseRepository
 * Tests knowledge base entry management
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { createTestProject } from '../../../__tests__/helpers/test-fixtures';
import { KnowledgeBaseRepository, CreateKnowledgeBaseInput } from '../knowledge-base.repository';

describe('KnowledgeBaseRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let kbRepo: KnowledgeBaseRepository;
  let projectId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('kb-repo-test');
    testDb = new TestDatabase(testWorkspace, 'kb-repo');
    const dbManager = await testDb.initialize();
    kbRepo = new KnowledgeBaseRepository(dbManager);

    const project = createTestProject(dbManager, {
      workspacePath: testWorkspace,
      name: `kb-repo-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    });
    projectId = project.id;
    
    // Create test agents and tasks to satisfy foreign key constraints
    const db = dbManager.getDatabase();
    db.prepare(`
      INSERT INTO agents (id, project_id, type, name, capabilities, specializations, 
                         file_patterns, file_mappings, labels, prompt_config, limits_config)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'agent-1',
      projectId,
      'main',
      'Test Agent',
      JSON.stringify({}),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify({}),
      JSON.stringify({})
    );
    
    // Create test task
    db.prepare(`
      INSERT INTO tasks (id, project_id, title, state, workspace_path)
      VALUES (?, ?, ?, ?, ?)
    `).run('task-1', projectId, 'Test Task', 'BACKLOG', testWorkspace);
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('create', () => {
    it('should create knowledge base entry', () => {
      const input: CreateKnowledgeBaseInput = {
        projectId,
        agentId: 'agent-1',
        contentType: 'api',
        content: {
          endpoint: '/api/users',
          method: 'GET',
          response: { users: [] },
        },
      };

      const entry = kbRepo.create(input);

      expect(entry.id).toBeDefined();
      expect(entry.projectId).toBe(projectId);
      expect(entry.agentId).toBe('agent-1');
      expect(entry.contentType).toBe('api');
      expect(entry.content).toEqual(input.content);
    });

    it('should create entry with task ID', () => {
      const input: CreateKnowledgeBaseInput = {
        projectId,
        taskId: 'task-1',
        agentId: 'agent-1',
        contentType: 'decision',
        content: {
          decision: 'Use TypeScript',
          rationale: 'Type safety',
        },
      };

      const entry = kbRepo.create(input);

      expect(entry.taskId).toBe('task-1');
    });

    it('should create entry with metadata', () => {
      const input: CreateKnowledgeBaseInput = {
        projectId,
        agentId: 'agent-1',
        contentType: 'component',
        content: { name: 'Button', props: [] },
        metadata: { author: 'agent-1', version: '1.0' },
      };

      const entry = kbRepo.create(input);

      expect(entry.metadata).toEqual({ author: 'agent-1', version: '1.0' });
    });

    it('should support all content types', () => {
      const types: Array<'api' | 'component' | 'test' | 'decision' | 'documentation' | 'other'> = [
        'api',
        'component',
        'test',
        'decision',
        'documentation',
        'other',
      ];

      for (const type of types) {
        const entry = kbRepo.create({
          projectId,
          agentId: 'agent-1',
          contentType: type,
          content: { type },
        });

        expect(entry.contentType).toBe(type);
      }
    });
  });

  describe('getById', () => {
    it('should find entry by ID', () => {
      const created = kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'api',
        content: { endpoint: '/test' },
      });

      const found = kbRepo.getById(created.id);

      expect(found).not.toBeNull();
      expect(found?.id).toBe(created.id);
    });

    it('should return null for non-existent entry', () => {
      const found = kbRepo.getById('non-existent');
      expect(found).toBeNull();
    });
  });

  describe('getByProject', () => {
    it('should find all entries for project', () => {
      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'api',
        content: { endpoint: '/api/1' },
      });

      kbRepo.create({
        projectId,
        agentId: 'agent-2',
        contentType: 'component',
        content: { name: 'Component1' },
      });

      const entries = kbRepo.getByProject(projectId);

      expect(entries).toHaveLength(2);
    });

    it('should filter by content type', () => {
      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'api',
        content: { endpoint: '/api/1' },
      });

      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'component',
        content: { name: 'Component1' },
      });

      const apiEntries = kbRepo.getByProject(projectId, 'api');

      expect(apiEntries).toHaveLength(1);
      expect(apiEntries[0].contentType).toBe('api');
    });

    it('should return empty array for project with no entries', () => {
      const entries = kbRepo.getByProject('other-project');
      expect(entries).toHaveLength(0);
    });
  });

  describe('getByTask', () => {
    it('should find entries for task', () => {
      kbRepo.create({
        projectId,
        taskId: 'task-1',
        agentId: 'agent-1',
        contentType: 'decision',
        content: { decision: 'Test' },
      });

      kbRepo.create({
        projectId,
        taskId: 'task-1',
        agentId: 'agent-1',
        contentType: 'documentation',
        content: { doc: 'Test' },
      });

      const entries = kbRepo.getByTask('task-1');

      expect(entries).toHaveLength(2);
      expect(entries.every(e => e.taskId === 'task-1')).toBe(true);
    });

    it('should return empty array for task with no entries', () => {
      const entries = kbRepo.getByTask('non-existent-task');
      expect(entries).toHaveLength(0);
    });
  });

  describe('getByAgent', () => {
    it('should find entries for agent', () => {
      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'api',
        content: { endpoint: '/test' },
      });

      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'component',
        content: { name: 'Test' },
      });

      const entries = kbRepo.getByAgent('agent-1');

      expect(entries).toHaveLength(2);
      expect(entries.every(e => e.agentId === 'agent-1')).toBe(true);
    });

    it('should filter by content type', () => {
      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'api',
        content: { endpoint: '/test' },
      });

      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'component',
        content: { name: 'Test' },
      });

      const apiEntries = kbRepo.getByAgent('agent-1', 'api');

      expect(apiEntries).toHaveLength(1);
      expect(apiEntries[0].contentType).toBe('api');
    });
  });

  describe('search', () => {
    it('should search by query', () => {
      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'api',
        content: { endpoint: '/api/users', description: 'User API' },
      });

      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'component',
        content: { name: 'UserButton', description: 'Button for users' },
      });

      const results = kbRepo.search(projectId, 'user');

      expect(results.length).toBeGreaterThan(0);
    });

    it('should filter by content type in search', () => {
      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'api',
        content: { endpoint: '/api/users' },
      });

      kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'component',
        content: { name: 'UserComponent' },
      });

      const apiResults = kbRepo.search(projectId, 'user', 'api');

      expect(apiResults.every(r => r.contentType === 'api')).toBe(true);
    });
  });

  describe('delete', () => {
    it('should delete entry', () => {
      const entry = kbRepo.create({
        projectId,
        agentId: 'agent-1',
        contentType: 'api',
        content: { endpoint: '/test' },
      });

      const success = kbRepo.delete(entry.id);
      expect(success).toBe(true);

      const found = kbRepo.getById(entry.id);
      expect(found).toBeNull();
    });

    it('should return false for non-existent entry', () => {
      const result = kbRepo.delete('non-existent');
      expect(result).toBe(false);
    });
  });
});
