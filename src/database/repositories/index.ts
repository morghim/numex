/**
 * Repository Module Exports
 * Central export point for all repository-related code
 */

// Base types and interfaces
export * from './base/types';
export * from './base/BaseRepository';
export * from './base/UnitOfWork';

// Generic repository interface
export * from './interfaces/IRepository';

// Specific repository interfaces
export * from './interfaces/ITodoRepository';
export * from './interfaces/ITaskRepository';
export * from './interfaces/IProjectRepository';

// Specification pattern
export * from './specifications/ISpecification';

// Repository implementations
export { TodoRepository } from './TodoRepository.new';

// Legacy exports (for backward compatibility during migration)
export { TodoRepository as LegacyTodoRepository } from './todo.repository';
export { TaskRepository as LegacyTaskRepository } from './task.repository';
export { ProjectRepository as LegacyProjectRepository } from './project.repository';

// Repository factory
export * from './RepositoryFactory';
