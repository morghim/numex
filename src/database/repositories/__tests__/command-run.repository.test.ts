/**
 * Unit Tests for CommandRunRepository
 * Tests command run tracking and idempotency
 */
/// <reference path="../../../vitest.d.ts" />

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { createTestProject } from '../../../__tests__/helpers/test-fixtures';
import { CommandRunRepository, CreateCommandRunInput } from '../command-run.repository';

describe('CommandRunRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let commandRunRepo: CommandRunRepository;
  let projectId: string;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('command-run-repo-test');
    testDb = new TestDatabase(testWorkspace, 'command-run-repo');
    const dbManager = await testDb.initialize();
    commandRunRepo = new CommandRunRepository(dbManager);

    const project = createTestProject(dbManager, { workspacePath: testWorkspace });
    projectId = project.id;
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('create', () => {
    it('should create command run with required fields', () => {
      const input: CreateCommandRunInput = {
        projectId,
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 123,
        command: '/review',
        commandKey: 'owner/repo:issue:123:/review',
        status: 'processing',
      };

      const commandRun = commandRunRepo.create(input);

      expect(commandRun.id).toBeDefined();
      expect(commandRun.projectId).toBe(projectId);
      expect(commandRun.repo).toBe('owner/repo');
      expect(commandRun.targetType).toBe('issue');
      expect(commandRun.targetNumber).toBe(123);
      expect(commandRun.command).toBe('/review');
      expect(commandRun.status).toBe('processing');
      expect(commandRun.createdAt).toBeInstanceOf(Date);
    });

    it('should create command run with optional fields', () => {
      const input: CreateCommandRunInput = {
        projectId,
        repo: 'owner/repo',
        targetType: 'pr',
        targetNumber: 456,
        command: '/plan',
        commandKey: 'owner/repo:pr:456:/plan',
        status: 'done',
        sourceCommentId: 'comment-123',
        sourceCommentUrl: 'https://github.com/owner/repo/pull/456#issuecomment-123',
        resultUrl: 'https://github.com/owner/repo/pull/789',
        resultJson: { pr_number: 789 },
      };

      const commandRun = commandRunRepo.create(input);

      expect(commandRun.sourceCommentId).toBe('comment-123');
      expect(commandRun.sourceCommentUrl).toBe('https://github.com/owner/repo/pull/456#issuecomment-123');
      expect(commandRun.resultUrl).toBe('https://github.com/owner/repo/pull/789');
      expect(commandRun.resultJson).toEqual({ pr_number: 789 });
    });
  });

  describe('getByCommandKey', () => {
    it('should find command run by key', () => {
      const created = commandRunRepo.create({
        projectId,
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 123,
        command: '/review',
        commandKey: 'unique-key-123',
        status: 'processing',
      });

      const found = commandRunRepo.getByCommandKey('unique-key-123');

      expect(found).not.toBeNull();
      expect(found?.id).toBe(created.id);
      expect(found?.commandKey).toBe('unique-key-123');
    });

    it('should return null for non-existent key', () => {
      const found = commandRunRepo.getByCommandKey('non-existent-key');
      expect(found).toBeNull();
    });
  });

  describe('getRecentByTarget', () => {
    it('should get recent command runs for target', () => {
      // Create multiple command runs
      commandRunRepo.create({
        projectId,
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 123,
        command: '/review',
        commandKey: 'key-1',
        status: 'done',
      });

      commandRunRepo.create({
        projectId,
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 123,
        command: '/plan',
        commandKey: 'key-2',
        status: 'processing',
      });

      const recent = commandRunRepo.getRecentByTarget({
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 123,
      });

      expect(recent).toHaveLength(2);
    });

    it('should limit results', () => {
      // Create 5 command runs
      for (let i = 0; i < 5; i++) {
        commandRunRepo.create({
          projectId,
          repo: 'owner/repo',
          targetType: 'issue',
          targetNumber: 123,
          command: '/review',
          commandKey: `key-${i}`,
          status: 'done',
        });
      }

      const recent = commandRunRepo.getRecentByTarget({
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 123,
        limit: 3,
      });

      expect(recent).toHaveLength(3);
    });

    it('should return empty array when no runs exist', () => {
      const recent = commandRunRepo.getRecentByTarget({
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 999,
      });

      expect(recent).toHaveLength(0);
    });
  });

  describe('getRecentByTargetAndCommand', () => {
    it('should return most recent run for target and command', () => {
      commandRunRepo.create({
        projectId,
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/plan',
        commandKey: 'owner/repo:issue:42:/plan',
        status: 'done',
      });
      commandRunRepo.create({
        projectId,
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/validate-implementation',
        commandKey: 'owner/repo:issue:42:/validate-implementation',
        status: 'done',
        resultJson: { kind: 'validate-implementation', coverageReport: 'OK', gaps: [] },
      });

      const recent = commandRunRepo.getRecentByTargetAndCommand({
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 42,
        command: '/validate-implementation',
        limit: 1,
      });

      expect(recent).toHaveLength(1);
      expect(recent[0].command).toBe('/validate-implementation');
      expect(recent[0].resultJson).toEqual({ kind: 'validate-implementation', coverageReport: 'OK', gaps: [] });
    });

    it('should return empty when no run for that command', () => {
      const recent = commandRunRepo.getRecentByTargetAndCommand({
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 99,
        command: '/validate-implementation',
      });
      expect(recent).toHaveLength(0);
    });
  });

  describe('updateStatusByKey', () => {
    it('should update status', () => {
      const created = commandRunRepo.create({
        projectId,
        repo: 'owner/repo',
        targetType: 'issue',
        targetNumber: 123,
        command: '/review',
        commandKey: 'update-key',
        status: 'processing',
      });

      const updated = commandRunRepo.updateStatusByKey('update-key', {
        status: 'done',
        resultUrl: 'https://github.com/owner/repo/pull/456',
      });

      expect(updated).not.toBeNull();
      expect(updated?.status).toBe('done');
      expect(updated?.resultUrl).toBe('https://github.com/owner/repo/pull/456');
    });

    it('should return null for non-existent key', () => {
      const result = commandRunRepo.updateStatusByKey('non-existent', {
        status: 'done',
      });

      expect(result).toBeNull();
    });
  });
});
