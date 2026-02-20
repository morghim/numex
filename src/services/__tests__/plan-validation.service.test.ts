/**
 * Unit tests for PlanValidationService (Issue #90)
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../__tests__/helpers/test-db';
import { createTestProject } from '../../__tests__/helpers/test-fixtures';
import { planValidationService } from '../plan-validation.service';

describe('PlanValidationService', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let projectId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('plan-validation-service-test');
    testDb = new TestDatabase(testWorkspace, 'plan-validation-service');
    const dbManager = await testDb.initialize();
    const project = createTestProject(dbManager, { workspacePath: testWorkspace });
    projectId = project.id;
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('savePending', () => {
    it('saves pending validation and returns record', async () => {
      const pv = await planValidationService.savePending({
        workspacePath: testWorkspace,
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
      });
      expect(pv.id).toBeDefined();
      expect(pv.validationResult).toBe('pending');
      expect(pv.taskId).toBe('task-1');
      expect(pv.projectId).toBe(projectId);
    });

    it('saves with approved result when provided', async () => {
      const pv = await planValidationService.savePending({
        workspacePath: testWorkspace,
        projectId,
        taskId: 'task-2',
        repo: 'owner/repo',
        issueNumber: 1,
        validationResult: 'approved',
        reason: 'Auto-approved',
      });
      expect(pv.validationResult).toBe('approved');
      expect(pv.reason).toBe('Auto-approved');
    });
  });

  describe('updateResult', () => {
    it('updates validation result', async () => {
      await planValidationService.savePending({
        workspacePath: testWorkspace,
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
      });
      const updated = await planValidationService.updateResult(testWorkspace, projectId, 'task-1', 'approved', 'Looks good');
      expect(updated).not.toBeNull();
      expect(updated!.validationResult).toBe('approved');
      expect(updated!.reason).toBe('Looks good');
    });

    it('returns null when no record exists', async () => {
      const updated = await planValidationService.updateResult(testWorkspace, projectId, 'nonexistent', 'approved');
      expect(updated).toBeNull();
    });
  });

  describe('getOrSetWithTimeout', () => {
    it('returns null when no record', async () => {
      const decision = await planValidationService.getOrSetWithTimeout(testWorkspace, projectId, 'nonexistent');
      expect(decision).toBeNull();
    });

    it('returns decision when record has non-pending result', async () => {
      await planValidationService.savePending({
        workspacePath: testWorkspace,
        projectId,
        taskId: 'task-1',
        repo: 'owner/repo',
        issueNumber: 42,
        validationResult: 'rejected',
        reason: 'Rejected',
      });
      const decision = await planValidationService.getOrSetWithTimeout(testWorkspace, projectId, 'task-1');
      expect(decision).not.toBeNull();
      expect(decision!.result).toBe('rejected');
      expect(decision!.fromTimeout).toBe(false);
    });
  });
});
