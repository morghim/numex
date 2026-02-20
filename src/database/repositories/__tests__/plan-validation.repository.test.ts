/**
 * Unit tests for PlanValidationRepository (Issue #90)
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { createTestProject } from '../../../__tests__/helpers/test-fixtures';
import { PlanValidationRepository } from '../plan-validation.repository';

vi.mock('../../../config/index.js', () => ({
  config: {
    planValidationTimeoutMs: 0,
    planValidationSkipIfTimeout: 'skip-create' as const,
  },
}));

describe('PlanValidationRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let repo: PlanValidationRepository;
  let projectId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('plan-validation-repo-test');
    testDb = new TestDatabase(testWorkspace, 'plan-validation-repo');
    const dbManager = await testDb.initialize();
    const project = createTestProject(dbManager, { workspacePath: testWorkspace });
    projectId = project.id;
    repo = new PlanValidationRepository(dbManager);
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('create', () => {
    it('creates record with pending result by default', () => {
      const pv = repo.create({
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
        planCompletedAt: new Date().toISOString(),
      });
      expect(pv.id).toBeDefined();
      expect(pv.validationResult).toBe('pending');
      expect(pv.validationResultAt).toBeNull();
      expect(pv.reason).toBeNull();
    });

    it('creates record with approved result when provided', () => {
      const pv = repo.create({
        projectId,
        taskId: 'task-2',
        repo: 'owner/repo',
        issueNumber: 1,
        planCompletedAt: new Date().toISOString(),
        validationResult: 'approved',
        reason: 'Looks good',
      });
      expect(pv.validationResult).toBe('approved');
      expect(pv.validationResultAt).toBeDefined();
      expect(pv.reason).toBe('Looks good');
    });

    it('replace existing record for same project_id and task_id (INSERT OR REPLACE)', () => {
      const now = new Date().toISOString();
      repo.create({
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
        planCompletedAt: now,
        validationResult: 'pending',
      });
      const second = repo.create({
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
        planCompletedAt: now,
        validationResult: 'rejected',
        reason: 'Rejected',
      });
      expect(second.validationResult).toBe('rejected');
      const got = repo.getByTaskId(projectId, 'task-1');
      expect(got?.validationResult).toBe('rejected');
    });
  });

  describe('getByTaskId', () => {
    it('returns null when no record', () => {
      expect(repo.getByTaskId(projectId, 'nonexistent')).toBeNull();
    });

    it('returns record when exists', () => {
      repo.create({
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
        planCompletedAt: new Date().toISOString(),
      });
      const got = repo.getByTaskId(projectId, 'task-1');
      expect(got).not.toBeNull();
      expect(got!.taskId).toBe('task-1');
      expect(got!.projectId).toBe(projectId);
    });
  });

  describe('updateResult', () => {
    it('updates validation result and sets resultAt and reason', () => {
      repo.create({
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
        planCompletedAt: new Date().toISOString(),
      });
      const updated = repo.updateResult(projectId, 'task-1', 'approved', 'Approved by user');
      expect(updated).not.toBeNull();
      expect(updated!.validationResult).toBe('approved');
      expect(updated!.validationResultAt).toBeDefined();
      expect(updated!.reason).toBe('Approved by user');
    });

    it('returns null when no record to update', () => {
      const updated = repo.updateResult(projectId, 'nonexistent', 'approved');
      expect(updated).toBeNull();
    });
  });

  describe('getOrSetWithTimeout', () => {
    it('returns null when no record', () => {
      expect(repo.getOrSetWithTimeout(projectId, 'nonexistent')).toBeNull();
    });

    it('returns decision when result is not pending', () => {
      repo.create({
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
        planCompletedAt: new Date().toISOString(),
        validationResult: 'approved',
        reason: 'OK',
      });
      const decision = repo.getOrSetWithTimeout(projectId, 'task-1');
      expect(decision).not.toBeNull();
      expect(decision!.result).toBe('approved');
      expect(decision!.fromTimeout).toBe(false);
      expect(decision!.reason).toBe('OK');
    });

    it('when pending and timeout elapsed, applies skip behavior and returns fromTimeout true', () => {
      const past = new Date(Date.now() - 10000).toISOString();
      repo.create({
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
        planCompletedAt: past,
        validationResult: 'pending',
      });
      const decision = repo.getOrSetWithTimeout(projectId, 'task-1');
      expect(decision).not.toBeNull();
      expect(decision!.result).toBe('skipped');
      expect(decision!.fromTimeout).toBe(true);
      expect(decision!.reason).toContain('Timeout');
    });
  });
});
