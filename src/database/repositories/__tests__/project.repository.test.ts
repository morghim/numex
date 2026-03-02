/**
 * Unit Tests for ProjectRepository
 * Tests project CRUD operations
 */

import * as path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../../__tests__/helpers/test-db';
import { ProjectRepository, CreateProjectInput } from '../project.repository';

describe('ProjectRepository', () => {
  let testWorkspace: string;
  let testDb: TestDatabase;
  let projectRepo: ProjectRepository;

  beforeEach(async () => {
    testWorkspace = await createTestWorkspace('project-repo-test');
    testDb = new TestDatabase(testWorkspace, 'project-repo');
    const dbManager = await testDb.initialize();
    projectRepo = new ProjectRepository(dbManager);
  });

  afterEach(async () => {
    await testDb.cleanup();
    await cleanupTestWorkspace(testWorkspace);
  });

  describe('create', () => {
    it('should create project', () => {
      const input: CreateProjectInput = {
        id: 'proj-1',
        name: 'Test Project',
        githubRepo: 'owner/repo',
        workspacePath: '/path/to/workspace',
        databasePath: '/path/to/db',
        snapshotsDir: '/path/to/snapshots',
        sessionsFile: '/path/to/sessions.json',
      };

      const project = projectRepo.create(input);

      expect(project.id).toBe('proj-1');
      expect(project.name).toBe('Test Project');
      expect(project.githubRepo).toBe('owner/repo');
      expect(project.active).toBe(true);
    });

    it('should require project ID', () => {
      const input: any = {
        name: 'Test',
        githubRepo: 'owner/repo',
        workspacePath: '/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
      };

      expect(() => projectRepo.create(input)).toThrow('Project ID is required');
    });

    it('should require project name', () => {
      const input: any = {
        id: 'proj-1',
        githubRepo: 'owner/repo',
        workspacePath: '/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
      };

      expect(() => projectRepo.create(input)).toThrow('Project name is required');
    });

    it('should require GitHub repo', () => {
      const input: any = {
        id: 'proj-1',
        name: 'Test',
        workspacePath: '/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
      };

      expect(() => projectRepo.create(input)).toThrow('GitHub repository is required');
    });

    it('should require workspace path', () => {
      const input: any = {
        id: 'proj-1',
        name: 'Test',
        githubRepo: 'owner/repo',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
      };

      expect(() => projectRepo.create(input)).toThrow('Workspace path is required');
    });

    it('should create with GitHub project ID', () => {
      const input: CreateProjectInput = {
        id: 'proj-2',
        name: 'Test',
        githubRepo: 'owner/repo',
        githubProjectId: 'PVT_123',
        workspacePath: '/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
      };

      const project = projectRepo.create(input);
      expect(project.githubProjectId).toBe('PVT_123');
    });

    it('should create with analysis', () => {
      const input: CreateProjectInput = {
        id: 'proj-3',
        name: 'Test',
        githubRepo: 'owner/repo',
        workspacePath: '/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
        analysis: JSON.stringify({ language: 'typescript' }),
      };

      const project = projectRepo.create(input);
      expect(project.analysis).toBe(JSON.stringify({ language: 'typescript' }));
    });

    it('should create with config', () => {
      const input: CreateProjectInput = {
        id: 'proj-4',
        name: 'Test',
        githubRepo: 'owner/repo',
        workspacePath: '/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
        config: JSON.stringify({ setting: 'value' }),
      };

      const project = projectRepo.create(input);
      expect(project.config).toBe(JSON.stringify({ setting: 'value' }));
    });
  });

  describe('getById', () => {
    it('should find project by ID', () => {
      const created = projectRepo.create({
        id: 'proj-5',
        name: 'Test',
        githubRepo: 'owner/repo',
        workspacePath: '/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
      });

      const found = projectRepo.getById('proj-5');

      expect(found).not.toBeNull();
      expect(found?.id).toBe('proj-5');
    });

    it('should return null for non-existent project', () => {
      const found = projectRepo.getById('non-existent');
      expect(found).toBeNull();
    });

    it('should throw for invalid ID', () => {
      expect(() => projectRepo.getById('')).toThrow('Invalid project ID');
    });
  });

  describe('getByWorkspacePath', () => {
    it('should find project by workspace path', () => {
      projectRepo.create({
        id: 'proj-6',
        name: 'Test',
        githubRepo: 'owner/repo',
        workspacePath: '/unique/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
      });

      const found = projectRepo.getByWorkspacePath('/unique/path');

      expect(found).not.toBeNull();
      expect(found?.workspacePath).toBe('/unique/path');
    });

    it('should return null for non-existent path', () => {
      const found = projectRepo.getByWorkspacePath('/non/existent');
      expect(found).toBeNull();
    });

    it('should find project when lookup uses relative path that resolves to stored absolute', () => {
      projectRepo.create({
        id: 'proj-workspace-path-resolve',
        name: 'PathResolve',
        githubRepo: 'owner/repo',
        workspacePath: testWorkspace,
        databasePath: `${testWorkspace}/.opencode/database.db`,
        snapshotsDir: `${testWorkspace}/.snapshots`,
        sessionsFile: `${testWorkspace}/sessions.json`,
      });

      const relativePath = path.relative(process.cwd(), testWorkspace) || '.';
      const found = projectRepo.getByWorkspacePath(relativePath);
      expect(found).not.toBeNull();
      expect(found?.id).toBe('proj-workspace-path-resolve');
      expect(path.resolve(found!.workspacePath)).toBe(path.resolve(testWorkspace));
    });
  });

  describe('getActive', () => {
    it('should find active projects', () => {
      projectRepo.create({
        id: 'proj-7',
        name: 'Active 1',
        githubRepo: 'owner/repo1',
        workspacePath: '/path1',
        databasePath: '/path/db1',
        snapshotsDir: '/path/snapshots1',
        sessionsFile: '/path/sessions1.json',
      });

      projectRepo.create({
        id: 'proj-8',
        name: 'Active 2',
        githubRepo: 'owner/repo2',
        workspacePath: '/path2',
        databasePath: '/path/db2',
        snapshotsDir: '/path/snapshots2',
        sessionsFile: '/path/sessions2.json',
      });

      const active = projectRepo.getActive();

      expect(active.length).toBeGreaterThanOrEqual(2);
      expect(active.every(p => p.active)).toBe(true);
    });
  });

  describe('setActive', () => {
    it('should activate project', () => {
      const project = projectRepo.create({
        id: 'proj-9',
        name: 'Test',
        githubRepo: 'owner/repo',
        workspacePath: '/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
      });

      const result = projectRepo.setActive(project.id, true);
      expect(result).toBe(true);

      const updated = projectRepo.getById(project.id);
      expect(updated?.active).toBe(true);
    });

    it('should deactivate project', () => {
      const project = projectRepo.create({
        id: 'proj-10',
        name: 'Test',
        githubRepo: 'owner/repo',
        workspacePath: '/path',
        databasePath: '/path/db',
        snapshotsDir: '/path/snapshots',
        sessionsFile: '/path/sessions.json',
      });

      const result = projectRepo.setActive(project.id, false);
      expect(result).toBe(true);

      const updated = projectRepo.getById(project.id);
      expect(updated?.active).toBe(false);
    });
  });
});
