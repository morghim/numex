/**
 * Repository Factory
 * Centralized factory for creating repository instances
 * Implements Dependency Injection pattern
 */

import { DatabaseManager } from '../db.js';
import { UnitOfWork, IUnitOfWork } from './base/UnitOfWork.js';
import { TodoRepository } from './TodoRepository.new.js';
import { ITodoRepository } from './interfaces/ITodoRepository.js';
import { ITaskRepository } from './interfaces/ITaskRepository.js';
import { IProjectRepository } from './interfaces/IProjectRepository.js';

/**
 * Repository Factory Interface
 */
export interface IRepositoryFactory {
  /**
   * Create TodoRepository instance
   */
  createTodoRepository(): ITodoRepository;

  /**
   * Create TaskRepository instance
   */
  createTaskRepository(): ITaskRepository;

  /**
   * Create ProjectRepository instance
   */
  createProjectRepository(): IProjectRepository;

  /**
   * Create Unit of Work instance
   */
  createUnitOfWork(): IUnitOfWork;

  /**
   * Get database manager
   */
  getDatabaseManager(): DatabaseManager;
}

/**
 * Repository Factory Implementation
 * Singleton pattern for consistent instances
 */
export class RepositoryFactory implements IRepositoryFactory {
  private static instance: RepositoryFactory;
  private dbManager: DatabaseManager;

  // Cache repositories for reuse
  private todoRepository?: ITodoRepository;
  private taskRepository?: ITaskRepository;
  private projectRepository?: IProjectRepository;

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

  createTaskRepository(): ITaskRepository {
    // Import and instantiate when implemented
    throw new Error('TaskRepository not yet implemented with new pattern');
  }

  createProjectRepository(): IProjectRepository {
    // Import and instantiate when implemented
    throw new Error('ProjectRepository not yet implemented with new pattern');
  }

  createUnitOfWork(): IUnitOfWork {
    return new UnitOfWork(this.dbManager);
  }

  /**
   * Create all repositories within a Unit of Work
   * Useful for transactions spanning multiple repositories
   */
  createRepositoriesWithUnitOfWork(): {
    unitOfWork: IUnitOfWork;
    todos: ITodoRepository;
    tasks: ITaskRepository;
    projects: IProjectRepository;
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
 * Helper function to get repository factory instance
 */
export function getRepositoryFactory(
  dbManager: DatabaseManager
): RepositoryFactory {
  return RepositoryFactory.getInstance(dbManager);
}
