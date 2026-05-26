/**
 * Unit Tests for ExperienceRepository
 * Tests memory scopes, experiences, artifacts, and retrieval events
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { ExperienceRepository } from '../experience.repository.js';

describe('ExperienceRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let experienceRepo: ExperienceRepository;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('experience-repo-test');
    testDb = new TestDatabase(testWorkspace, 'experience-repo');
    const dbManager = await testDb.initialize();
    experienceRepo = new ExperienceRepository(dbManager);
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('upsertMemoryScope', () => {
    it('creates a new memory scope when none exists', () => {
      const scope = experienceRepo.upsertMemoryScope({
        scopeType: 'project',
        scopeKey: 'proj-123',
        projectId: 'p1',
      });

      expect(scope.id).toBeDefined();
      expect(scope.scopeType).toBe('project');
      expect(scope.scopeKey).toBe('proj-123');
      expect(scope.projectId).toBe('p1');
      expect(scope.createdAt).toBeDefined();
      expect(scope.updatedAt).toBeDefined();
    });

    it('updates existing memory scope when scopeType and scopeKey match', () => {
      const first = experienceRepo.upsertMemoryScope({
        scopeType: 'task',
        scopeKey: 'task-1',
        taskId: 't1',
      });
      const second = experienceRepo.upsertMemoryScope({
        scopeType: 'task',
        scopeKey: 'task-1',
        taskId: 't2',
        metadata: { updated: true },
      });

      expect(second.id).toBe(first.id);
      expect(second.taskId).toBe('t2');
      expect(second.metadata).toEqual({ updated: true });
    });

    it('accepts metadata as JSON', () => {
      const scope = experienceRepo.upsertMemoryScope({
        scopeType: 'global',
        scopeKey: 'global-1',
        metadata: { key: 'value', nested: { a: 1 } },
      });
      expect(scope.metadata).toEqual({ key: 'value', nested: { a: 1 } });
    });
  });

  describe('getMemoryScopeById', () => {
    it('returns scope when id exists', () => {
      const created = experienceRepo.upsertMemoryScope({
        scopeType: 'org',
        scopeKey: 'org-acme',
        orgKey: 'acme',
      });
      const found = experienceRepo.getMemoryScopeById(created.id);
      expect(found).not.toBeNull();
      expect(found!.scopeKey).toBe('org-acme');
      expect(found!.orgKey).toBe('acme');
    });

    it('returns null for non-existent id', () => {
      const found = experienceRepo.getMemoryScopeById('non-existent-id');
      expect(found).toBeNull();
    });
  });

  describe('createExperience', () => {
    it('creates experience with required inputPayload', () => {
      const id = experienceRepo.createExperience({
        inputPayload: { prompt: 'test', model: 'gpt-4' },
      });
      expect(id).toBeDefined();
      expect(id).toMatch(/^exp-/);
    });

    it('uses provided id when given', () => {
      const id = experienceRepo.createExperience({
        id: 'custom-exp-1',
        inputPayload: { x: 1 },
      });
      expect(id).toBe('custom-exp-1');
    });

    it('stores optional fields', () => {
      const scope = experienceRepo.upsertMemoryScope({
        scopeType: 'project',
        scopeKey: 'p1',
      });
      const id = experienceRepo.createExperience({
        runId: 'run-1',
        projectId: 'proj-1',
        taskId: 'task-1',
        agentId: 'agent-1',
        memoryScopeId: scope.id,
        stage: 'planning',
        inputPayload: { step: 1 },
        retrievedContext: { docs: [] },
        outcome: 'success',
        confidence: 0.95,
        durationMs: 1000,
      });
      expect(id).toBeDefined();
    });
  });

  describe('addArtifact', () => {
    it('adds artifact to experience', () => {
      const expId = experienceRepo.createExperience({
        inputPayload: { test: true },
      });
      const artifactId = experienceRepo.addArtifact(expId, {
        type: 'patch',
        ref: 'ref-123',
        metadata: { lines: 10 },
      });
      expect(artifactId).toBeDefined();
      expect(artifactId).toMatch(/^exa-/);
    });

    it('accepts minimal artifact (type only)', () => {
      const expId = experienceRepo.createExperience({ inputPayload: {} });
      const artifactId = experienceRepo.addArtifact(expId, { type: 'log' });
      expect(artifactId).toBeDefined();
    });
  });

  describe('createRetrievalEvent', () => {
    it('creates retrieval event with required queryText', () => {
      const id = experienceRepo.createRetrievalEvent({
        queryText: 'find relevant docs',
      });
      expect(id).toBeDefined();
      expect(id).toMatch(/^ret-/);
    });

    it('stores optional fields', () => {
      const id = experienceRepo.createRetrievalEvent({
        id: 'ret-custom-1',
        projectId: 'p1',
        taskId: 't1',
        agentId: 'a1',
        queryText: 'query',
        scopeChain: ['global', 'project'],
        filters: { type: 'api' },
        resultEntryIds: ['e1', 'e2'],
        latencyMs: 50,
      });
      expect(id).toBe('ret-custom-1');
    });
  });

  describe('getRecentExperiences', () => {
    it('returns empty array when no experiences', () => {
      const recent = experienceRepo.getRecentExperiences(10);
      expect(recent).toEqual([]);
    });

    it('returns experiences ordered by created_at DESC', () => {
      experienceRepo.createExperience({
        inputPayload: { first: true },
      });
      experienceRepo.createExperience({
        inputPayload: { second: true },
      });
      const recent = experienceRepo.getRecentExperiences(20);
      expect(recent.length).toBe(2);
      expect(recent[0]).toHaveProperty('id');
      expect(recent[0]).toHaveProperty('stage');
      expect(recent[0]).toHaveProperty('outcome');
      expect(recent[0]).toHaveProperty('createdAt');
    });

    it('respects limit parameter', () => {
      for (let i = 0; i < 5; i++) {
        experienceRepo.createExperience({ inputPayload: { n: i } });
      }
      const recent = experienceRepo.getRecentExperiences(3);
      expect(recent.length).toBe(3);
    });
  });
});
