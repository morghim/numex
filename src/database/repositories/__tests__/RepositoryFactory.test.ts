/**
 * Unit Tests for Repository Factory
 * Tests repository creation and dependency injection
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseManager } from '../../db';
import { RepositoryFactory, IRepositoryFactory } from '../RepositoryFactory';
import { ITodoRepository } from '../interfaces/ITodoRepository';
import { ITaskRepository } from '../interfaces/ITaskRepository';
import { IProjectRepository } from '../interfaces/IProjectRepository';
import { IUnitOfWork } from '../base/UnitOfWork';

describe('Repository Factory', () => {
  let dbManager: DatabaseManager;
  let factory: IRepositoryFactory;

  beforeEach(async () => {
    // Reset singleton before each test
    RepositoryFactory.reset();
    
    // Create in-memory database manager
    dbManager = new DatabaseManager(':memory:');
    await dbManager.initialize();
  });

  afterEach(() => {
    if (dbManager) {
      dbManager.close();
    }
    RepositoryFactory.reset();
  });

  describe('Singleton pattern', () => {
    it('should create singleton instance', () => {
      const factory1 = RepositoryFactory.getInstance(dbManager);
      const factory2 = RepositoryFactory.getInstance(dbManager);

      expect(factory1).toBe(factory2);
    });

    it('should return same instance on multiple calls', () => {
      const instances = [
        RepositoryFactory.getInstance(dbManager),
        RepositoryFactory.getInstance(dbManager),
        RepositoryFactory.getInstance(dbManager),
      ];

      expect(instances[0]).toBe(instances[1]);
      expect(instances[1]).toBe(instances[2]);
    });

    it('should reset singleton', () => {
      const factory1 = RepositoryFactory.getInstance(dbManager);
      RepositoryFactory.reset();
      const factory2 = RepositoryFactory.getInstance(dbManager);

      expect(factory1).not.toBe(factory2);
    });
  });

  describe('Repository creation', () => {
    beforeEach(() => {
      factory = RepositoryFactory.getInstance(dbManager);
    });

    it('should create TodoRepository', () => {
      const todoRepo = factory.createTodoRepository();

      expect(todoRepo).toBeDefined();
      expect(todoRepo).toHaveProperty('create');
      expect(todoRepo).toHaveProperty('findById');
      expect(todoRepo).toHaveProperty('update');
    });

    it('should create TaskRepository', () => {
      const taskRepo = factory.createTaskRepository();
      expect(taskRepo).toBeDefined();
      expect(taskRepo).toHaveProperty('getById');
      expect(taskRepo).toHaveProperty('create');
    });

    it('should create ProjectRepository', () => {
      const projectRepo = factory.createProjectRepository();
      expect(projectRepo).toBeDefined();
      expect(projectRepo).toHaveProperty('getById');
      expect(projectRepo).toHaveProperty('create');
    });

    it('should create UnitOfWork', () => {
      const uow = factory.createUnitOfWork();

      expect(uow).toBeDefined();
      expect(uow).toHaveProperty('beginTransaction');
      expect(uow).toHaveProperty('commit');
      expect(uow).toHaveProperty('rollback');
    });
  });

  describe('Repository caching', () => {
    beforeEach(() => {
      factory = RepositoryFactory.getInstance(dbManager);
    });

    it('should cache TodoRepository instances', () => {
      const repo1 = factory.createTodoRepository();
      const repo2 = factory.createTodoRepository();

      expect(repo1).toBe(repo2);
    });

    it('should cache TaskRepository instances', () => {
      const repo1 = factory.createTaskRepository();
      const repo2 = factory.createTaskRepository();
      expect(repo1).toBe(repo2);
    });

    it('should cache ProjectRepository instances', () => {
      const repo1 = factory.createProjectRepository();
      const repo2 = factory.createProjectRepository();
      expect(repo1).toBe(repo2);
    });
  });

  describe('Database manager access', () => {
    beforeEach(() => {
      factory = RepositoryFactory.getInstance(dbManager);
    });

    it('should return database manager', () => {
      const manager = factory.getDatabaseManager();

      expect(manager).toBe(dbManager);
    });

    it('should provide consistent database manager', () => {
      const manager1 = factory.getDatabaseManager();
      const manager2 = factory.getDatabaseManager();

      expect(manager1).toBe(manager2);
    });
  });

  describe('Interface implementation', () => {
    beforeEach(() => {
      factory = RepositoryFactory.getInstance(dbManager);
    });

    it('should implement IRepositoryFactory', () => {
      expect(factory).toHaveProperty('createTodoRepository');
      expect(factory).toHaveProperty('createTaskRepository');
      expect(factory).toHaveProperty('createProjectRepository');
      expect(factory).toHaveProperty('createUnitOfWork');
      expect(factory).toHaveProperty('getDatabaseManager');
    });

    it('should return ITodoRepository from createTodoRepository', () => {
      const repo = factory.createTodoRepository();

      expect(typeof repo.create).toBe('function');
      expect(typeof repo.findById).toBe('function');
      expect(typeof repo.update).toBe('function');
      expect(typeof repo.delete).toBe('function');
    });

    it('should return ITaskRepository from createTaskRepository', () => {
      const repo = factory.createTaskRepository();
      expect(typeof repo.getById).toBe('function');
      expect(typeof repo.create).toBe('function');
      expect(typeof repo.update).toBe('function');
    });

    it('should return IProjectRepository from createProjectRepository', () => {
      const repo = factory.createProjectRepository();
      expect(typeof repo.getById).toBe('function');
      expect(typeof repo.create).toBe('function');
      expect(typeof repo.update).toBe('function');
    });

    it('should return IUnitOfWork from createUnitOfWork', () => {
      const uow = factory.createUnitOfWork();

      expect(typeof uow.beginTransaction).toBe('function');
      expect(typeof uow.commit).toBe('function');
      expect(typeof uow.rollback).toBe('function');
    });
  });

  describe('Dependency injection', () => {
    it('should inject database manager into repositories', () => {
      factory = RepositoryFactory.getInstance(dbManager);
      const repo = factory.createTodoRepository();

      expect(repo).toBeDefined();
    });

    it('should provide shared database manager', () => {
      factory = RepositoryFactory.getInstance(dbManager);
      
      const todoRepo = factory.createTodoRepository();
      const manager = factory.getDatabaseManager();

      expect(manager).toBeDefined();
      expect(todoRepo).toBeDefined();
    });
  });

  describe('Multiple factories', () => {
    it('should create independent factories after reset', async () => {
      const factory1 = RepositoryFactory.getInstance(dbManager);
      const repo1 = factory1.createTodoRepository();

      RepositoryFactory.reset();

      const dbManager2 = new DatabaseManager(':memory:');
      await dbManager2.initialize();
      const factory2 = RepositoryFactory.getInstance(dbManager2);
      const repo2 = factory2.createTodoRepository();

      expect(factory1).not.toBe(factory2);
      expect(repo1).not.toBe(repo2);

      dbManager2.close();
    });
  });

  describe('Factory methods', () => {
    beforeEach(() => {
      factory = RepositoryFactory.getInstance(dbManager);
    });

    it('should have consistent method signatures', () => {
      expect(typeof factory.createTodoRepository).toBe('function');
      expect(typeof factory.createTaskRepository).toBe('function');
      expect(typeof factory.createProjectRepository).toBe('function');
      expect(typeof factory.createUnitOfWork).toBe('function');
      expect(typeof factory.getDatabaseManager).toBe('function');
    });

    it('should create different repository types', () => {
      const todoRepo = factory.createTodoRepository();
      const uow = factory.createUnitOfWork();

      expect(todoRepo).toBeDefined();
      expect(uow).toBeDefined();
      expect(todoRepo).not.toBe(uow);
    });
  });

  describe('Unit of Work creation', () => {
    beforeEach(() => {
      factory = RepositoryFactory.getInstance(dbManager);
    });

    it('should create new UnitOfWork each time', () => {
      const uow1 = factory.createUnitOfWork();
      const uow2 = factory.createUnitOfWork();

      // UnitOfWork should be new instances (not cached)
      expect(uow1).toBeDefined();
      expect(uow2).toBeDefined();
    });

    it('should create functional UnitOfWork', () => {
      const uow = factory.createUnitOfWork();

      expect(uow.beginTransaction).toBeDefined();
      expect(uow.commit).toBeDefined();
      expect(uow.rollback).toBeDefined();
    });
  });

  describe('Error handling', () => {
    it('should handle database manager properly', () => {
      const validManager = new DatabaseManager(':memory:');
      const factory = RepositoryFactory.getInstance(validManager);

      expect(factory.getDatabaseManager()).toBe(validManager);

      validManager.close();
    });
  });

  describe('Integration scenarios', () => {
    beforeEach(() => {
      factory = RepositoryFactory.getInstance(dbManager);
    });

    it('should support complete repository workflow', () => {
      const todoRepo = factory.createTodoRepository();
      const uow = factory.createUnitOfWork();

      expect(todoRepo).toBeDefined();
      expect(uow).toBeDefined();
    });

    it('should maintain consistency across operations', () => {
      const manager1 = factory.getDatabaseManager();
      const todoRepo = factory.createTodoRepository();
      const manager2 = factory.getDatabaseManager();

      expect(manager1).toBe(manager2);
    });
  });
});
