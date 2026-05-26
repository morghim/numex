/**
 * Unit Tests for Command Run Service
 * Tests command tracking and idempotency
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../__tests__/helpers/test-db';
import { createTestProject } from '../../__tests__/helpers/test-fixtures';
import { buildCommandKey, getCommandKeyCommand, commandRunService } from '../command-run.service';

describe('Command Run Service', () => {
  describe('buildCommandKey', () => {
    it('should build command key from components', () => {
      const key = buildCommandKey('owner/repo', 'issue', 123, '/plan');

      expect(key).toBe('owner/repo:issue:123:/plan');
    });

    it('should handle different target types', () => {
      const issueKey = buildCommandKey('owner/repo', 'issue', 123, '/plan');
      const prKey = buildCommandKey('owner/repo', 'pr', 456, '/review');

      expect(issueKey).toContain(':issue:');
      expect(prKey).toContain(':pr:');
    });

    it('should handle different command types', () => {
      const planKey = buildCommandKey('owner/repo', 'issue', 123, '/plan');
      const reviewKey = buildCommandKey('owner/repo', 'pr', 123, '/review');
      const fixKey = buildCommandKey('owner/repo', 'issue', 123, '/fix');

      expect(planKey).toContain(':/plan');
      expect(reviewKey).toContain(':/review');
      expect(fixKey).toContain(':/fix');
    });

    it('should create unique keys for different repos', () => {
      const key1 = buildCommandKey('owner1/repo1', 'issue', 123, '/plan');
      const key2 = buildCommandKey('owner2/repo2', 'issue', 123, '/plan');

      expect(key1).not.toBe(key2);
      expect(key1).toContain('owner1/repo1');
      expect(key2).toContain('owner2/repo2');
    });

    it('should create unique keys for different issue numbers', () => {
      const key1 = buildCommandKey('owner/repo', 'issue', 123, '/plan');
      const key2 = buildCommandKey('owner/repo', 'issue', 456, '/plan');

      expect(key1).not.toBe(key2);
      expect(key1).toContain(':123:');
      expect(key2).toContain(':456:');
    });

    it('should create unique keys for different commands', () => {
      const key1 = buildCommandKey('owner/repo', 'issue', 123, '/plan');
      const key2 = buildCommandKey('owner/repo', 'issue', 123, '/review');

      expect(key1).not.toBe(key2);
    });

    it('should handle repos with slashes', () => {
      const key = buildCommandKey('organization/my-repo', 'issue', 1, '/plan');

      expect(key).toBe('organization/my-repo:issue:1:/plan');
    });

    it('should handle single digit issue numbers', () => {
      const key = buildCommandKey('owner/repo', 'issue', 1, '/plan');

      expect(key).toContain(':1:');
    });

    it('should handle large issue numbers', () => {
      const key = buildCommandKey('owner/repo', 'issue', 999999, '/plan');

      expect(key).toContain(':999999:');
    });

    it('should be deterministic for same inputs', () => {
      const key1 = buildCommandKey('owner/repo', 'issue', 123, '/plan');
      const key2 = buildCommandKey('owner/repo', 'issue', 123, '/plan');

      expect(key1).toBe(key2);
    });

    it('should handle hyphens in repo names', () => {
      const key = buildCommandKey('my-org/my-repo-name', 'pr', 42, '/review');

      expect(key).toBe('my-org/my-repo-name:pr:42:/review');
    });

    it('should handle commands with hyphens', () => {
      const key = buildCommandKey('owner/repo', 'issue', 123, '/build-and-fix');

      expect(key).toContain(':/build-and-fix');
    });
  });

  describe('getCommandKeyCommand (Issue #90 idempotency)', () => {
    it('should return /plan for /proceed-to-plan so both share the same command-run key', () => {
      expect(getCommandKeyCommand('/proceed-to-plan')).toBe('/plan');
    });

    it('should return /plan unchanged for /plan', () => {
      expect(getCommandKeyCommand('/plan')).toBe('/plan');
    });

    it('should return other commands unchanged', () => {
      expect(getCommandKeyCommand('/review')).toBe('/review');
      expect(getCommandKeyCommand('/fix')).toBe('/fix');
    });
  });

  describe('getByKey, start, markDone, markFailed (critical path)', () => {
    let testWorkspace: string;
    let testDb: TestDatabase;

    beforeEach(async () => {
      testWorkspace = await createTestWorkspace('command-run-service-integration');
      testDb = new TestDatabase(testWorkspace, 'command-run-service');
      const dbManager = await testDb.initialize();
      createTestProject(dbManager, { workspacePath: testWorkspace });
    });

    afterEach(async () => {
      await testDb.cleanup();
      await cleanupTestWorkspace(testWorkspace);
    });

    it('getByKey returns null when no run exists', async () => {
      const key = buildCommandKey('owner/repo', 'issue', 42, '/plan');
      const run = await commandRunService.getByKey(testWorkspace, key);
      expect(run).toBeNull();
    });

    it('start creates run and getByKey returns it', async () => {
      const key = buildCommandKey('owner/repo', 'issue', 42, '/plan');
      const created = await commandRunService.start(testWorkspace, {
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/plan',
      });
      expect(created.commandKey).toBe(key);
      expect(created.status).toBe('processing');

      const found = await commandRunService.getByKey(testWorkspace, key);
      expect(found).not.toBeNull();
      expect(found!.id).toBe(created.id);
      expect(found!.status).toBe('processing');
    });

    it('start returns existing run when forceNew is false (dedupe)', async () => {
      const first = await commandRunService.start(testWorkspace, {
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/plan',
      });
      const second = await commandRunService.start(testWorkspace, {
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/plan',
        forceNew: false,
      });
      expect(second.id).toBe(first.id);
      expect(second.status).toBe('processing');
    });

    it('start creates new run when forceNew is true with commandKeyOverride', async () => {
      const first = await commandRunService.start(testWorkspace, {
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/plan',
      });
      const second = await commandRunService.start(testWorkspace, {
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/plan',
        forceNew: true,
        commandKeyOverride: 'owner/repo:issue:42:/plan:force-2',
      });
      expect(second.id).not.toBe(first.id);
      expect(second.commandKey).toBe('owner/repo:issue:42:/plan:force-2');
    });

    it('markDone updates status and result', async () => {
      const run = await commandRunService.start(testWorkspace, {
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/plan',
      });
      const updated = await commandRunService.markDone(testWorkspace, run.commandKey, {
        url: 'https://example.com/run',
        json: { workflowId: 'wf-1' },
      });
      expect(updated).not.toBeNull();
      expect(updated!.status).toBe('done');
      expect(updated!.resultUrl).toBe('https://example.com/run');
      expect(updated!.resultJson).toEqual({ workflowId: 'wf-1' });

      const found = await commandRunService.getByKey(testWorkspace, run.commandKey);
      expect(found!.status).toBe('done');
    });

    it('markFailed updates status and resultJson with error', async () => {
      const run = await commandRunService.start(testWorkspace, {
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/plan',
      });
      const updated = await commandRunService.markFailed(testWorkspace, run.commandKey, {
        message: 'Workflow failed',
        details: { code: 'ERR_TIMEOUT' },
      });
      expect(updated).not.toBeNull();
      expect(updated!.status).toBe('failed');
      expect(updated!.resultJson).toEqual({ error: 'Workflow failed', details: { code: 'ERR_TIMEOUT' } });

      const found = await commandRunService.getByKey(testWorkspace, run.commandKey);
      expect(found!.status).toBe('failed');
    });

    it('start throws when project not found for workspace', async () => {
      const emptyWorkspace = await createTestWorkspace('command-run-empty-ws');
      const emptyDb = new TestDatabase(emptyWorkspace, 'empty');
      await emptyDb.initialize();
      // Do not create a project — DB exists but has no projects
      try {
        await expect(
          commandRunService.start(emptyWorkspace, {
            repo: 'owner/repo',
            targetType: 'issue',
            targetNumber: 42,
            command: '/plan',
          })
        ).rejects.toThrow(/Project not found for workspace path/);
      } finally {
        await emptyDb.cleanup();
        await cleanupTestWorkspace(emptyWorkspace);
      }
    });
  });
});
