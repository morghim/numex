/**
 * Unit Tests for SessionRepository
 * Tests database operations for agent sessions
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { createTestProject } from '../../../__tests__/helpers/test-fixtures';
import { SessionRepository, CreateSessionInput } from '../session.repository';

describe('SessionRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let sessionRepo: SessionRepository;
  let projectId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('session-repo-test');
    testDb = new TestDatabase(testWorkspace, 'session-repo');
    const dbManager = await testDb.initialize();
    sessionRepo = new SessionRepository(dbManager);

    const project = createTestProject(dbManager, { workspacePath: testWorkspace });
    projectId = project.id;
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('create', () => {
    it('should create session with required fields', () => {
      const input: CreateSessionInput = {
        sessionId: 'session-123',
        projectId,
        agentId: 'agent-1',
        workspacePath: '/test/workspace',
      };

      const session = sessionRepo.create(input);

      expect(session.sessionId).toBe('session-123');
      expect(session.projectId).toBe(projectId);
      expect(session.agentId).toBe('agent-1');
      expect(session.workspacePath).toBe('/test/workspace');
      expect(session.status).toBe('active');
      expect(session.createdAt).toBeInstanceOf(Date);
      expect(session.updatedAt).toBeInstanceOf(Date);
    });

    it('should create session with optional fields', () => {
      const input: CreateSessionInput = {
        sessionId: 'session-456',
        projectId,
        taskId: 'task-1',
        agentId: 'agent-2',
        workspacePath: '/test/workspace',
        status: 'paused',
        context: { lastAction: 'code-review', progress: 50 },
      };

      const session = sessionRepo.create(input);

      expect(session.taskId).toBe('task-1');
      expect(session.status).toBe('paused');
      expect(session.context).toEqual({ lastAction: 'code-review', progress: 50 });
    });
  });

  describe('getById', () => {
    it('should find session by ID', () => {
      const created = sessionRepo.create({
        sessionId: 'find-me',
        projectId,
        agentId: 'agent-1',
        workspacePath: '/test/workspace',
      });

      const found = sessionRepo.getById('find-me');

      expect(found).not.toBeNull();
      expect(found?.sessionId).toBe('find-me');
    });

    it('should return null for non-existent session', () => {
      const found = sessionRepo.getById('non-existent');
      expect(found).toBeNull();
    });
  });

  describe('getByProject', () => {
    it('should find all sessions for project', () => {
      sessionRepo.create({
        sessionId: 'session-1',
        projectId,
        agentId: 'agent-1',
        workspacePath: '/test/workspace',
      });

      sessionRepo.create({
        sessionId: 'session-2',
        projectId,
        agentId: 'agent-2',
        workspacePath: '/test/workspace',
      });

      const sessions = sessionRepo.getByProject(projectId);

      expect(sessions).toHaveLength(2);
      expect(sessions.every((s) => s.projectId === projectId)).toBe(true);
    });

    it('should filter by status', () => {
      sessionRepo.create({
        sessionId: 'session-active',
        projectId,
        agentId: 'agent-1',
        workspacePath: '/test/workspace',
        status: 'active',
      });

      sessionRepo.create({
        sessionId: 'session-completed',
        projectId,
        agentId: 'agent-2',
        workspacePath: '/test/workspace',
        status: 'completed',
      });

      const activeSessions = sessionRepo.getByProject(projectId, 'active');

      expect(activeSessions).toHaveLength(1);
      expect(activeSessions[0].status).toBe('active');
    });

    it('should return empty array when no sessions exist', () => {
      const sessions = sessionRepo.getByProject('other-project');
      expect(sessions).toHaveLength(0);
    });
  });

  describe('updateStatus', () => {
    it('should update session status', () => {
      const session = sessionRepo.create({
        sessionId: 'session-update',
        projectId,
        agentId: 'agent-1',
        workspacePath: '/test/workspace',
        status: 'active',
      });

      const success = sessionRepo.updateStatus('session-update', 'completed');
      expect(success).toBe(true);

      const updated = sessionRepo.getById('session-update');
      expect(updated?.status).toBe('completed');
    });

    it('should return false for non-existent session', () => {
      const result = sessionRepo.updateStatus('non-existent', 'completed');
      expect(result).toBe(false);
    });
  });

  describe('updateContext', () => {
    it('should update session context', () => {
      const session = sessionRepo.create({
        sessionId: 'session-context',
        projectId,
        agentId: 'agent-1',
        workspacePath: '/test/workspace',
      });

      const newContext = { step: 'implementation', files: ['file1.ts', 'file2.ts'] };
      const success = sessionRepo.updateContext('session-context', newContext);
      expect(success).toBe(true);

      const updated = sessionRepo.getById('session-context');
      expect(updated?.context).toEqual(newContext);
    });

    it('should return false for non-existent session', () => {
      const result = sessionRepo.updateContext('non-existent', { test: 'data' });
      expect(result).toBe(false);
    });
  });

  describe('delete', () => {
    it('should delete session', () => {
      const session = sessionRepo.create({
        sessionId: 'delete-me',
        projectId,
        agentId: 'agent-1',
        workspacePath: '/test/workspace',
      });

      const success = sessionRepo.delete('delete-me');
      expect(success).toBe(true);

      const found = sessionRepo.getById('delete-me');
      expect(found).toBeNull();
    });

    it('should return false for non-existent session', () => {
      const result = sessionRepo.delete('non-existent');
      expect(result).toBe(false);
    });
  });
});
