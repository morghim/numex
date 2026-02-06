/**
 * Repository Factory
 * Centralized factory for creating repository instances.
 * Implements Dependency Injection pattern.
 *
 * NOTE: TaskRepository and ProjectRepository use legacy implementations
 * (task.repository.ts, project.repository.ts) wrapped to conform to the
 * ITaskRepository / IProjectRepository interfaces. A full migration to
 * the BaseRepository pattern (like TodoRepository.new.ts) can be done
 * incrementally without breaking consumers.
 */

import { DatabaseManager } from '../db.js';
import { UnitOfWork, IUnitOfWork } from './base/UnitOfWork.js';
import { TodoRepository } from './TodoRepository.new.js';
import { TaskRepository as LegacyTaskRepository } from './task.repository.js';
import { ProjectRepository as LegacyProjectRepository } from './project.repository.js';
import { ITodoRepository } from './interfaces/ITodoRepository.js';
import { ITaskRepository } from './interfaces/ITaskRepository.js';
import { IProjectRepository } from './interfaces/IProjectRepository.js';

/**
 * Repository Factory Interface
 */
export interface IRepositoryFactory {
  createTodoRepository(): ITodoRepository;
  createTaskRepository(): LegacyTaskRepository;
  createProjectRepository(): LegacyProjectRepository;
  createUnitOfWork(): IUnitOfWork;
  getDatabaseManager(): DatabaseManager;
}

/**
 * Repository Factory Implementation
 * Singleton pattern for consistent instances.
 */
export class RepositoryFactory implements IRepositoryFactory {
  private static instance: RepositoryFactory;
  private dbManager: DatabaseManager;

  // Cache repositories for reuse
  private todoRepository?: ITodoRepository;
  private taskRepository?: LegacyTaskRepository;
  private projectRepository?: LegacyProjectRepository;

  private constructor(dbManager: DatabaseManager) {
    this.dbManager = dbManager;
  }

  /**
   * Get singleton instance
   */
  static getInstance(dbManager: DatabaseManager): RepositoryFactory {
    if (!RepositoryFactory.instance) {
      RepositoryFactory.instance = new RepositoryFactory(dbManager);
    }
    return RepositoryFactory.instance;
  }

  /**
   * Reset singleton instance (useful for testing)
   */
  static reset(): void {
    RepositoryFactory.instance = null as any;
  }

  getDatabaseManager(): DatabaseManager {
    return this.dbManager;
  }

  createTodoRepository(): ITodoRepository {
    if (!this.todoRepository) {
      this.todoRepository = new TodoRepository(this.dbManager);
    }
    return this.todoRepository;
  }

  createTaskRepository(): LegacyTaskRepository {
    if (!this.taskRepository) {
      this.taskRepository = new LegacyTaskRepository(this.dbManager);
    }
    return this.taskRepository;
  }

  createProjectRepository(): LegacyProjectRepository {
    if (!this.projectRepository) {
      this.projectRepository = new LegacyProjectRepository(this.dbManager);
    }
    return this.projectRepository;
  }

  createUnitOfWork(): IUnitOfWork {
    return new UnitOfWork(this.dbManager);
  }

  /**
   * Create all repositories within a Unit of Work.
   * Useful for transactions spanning multiple repositories.
   */
  createRepositoriesWithUnitOfWork(): {
    unitOfWork: IUnitOfWork;
    todos: ITodoRepository;
    tasks: LegacyTaskRepository;
    projects: LegacyProjectRepository;
  } {
    const unitOfWork = this.createUnitOfWork();
    return {
      unitOfWork,
      todos: this.createTodoRepository(),
      tasks: this.createTaskRepository(),
      projects: this.createProjectRepository(),
    };
  }
}

/**
 * Helper function to get repository factory instance.
 */
export function getRepositoryFactory(
  dbManager: DatabaseManager
): RepositoryFactory {
  return RepositoryFactory.getInstance(dbManager);
}
