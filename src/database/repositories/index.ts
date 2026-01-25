/**
 * Repository Module Exports
 * Central export point for all repository-related code
 */

// Base types and interfaces
export * from './base/types.js';
export * from './base/BaseRepository.js';
export * from './base/UnitOfWork.js';

// Generic repository interface
export * from './interfaces/IRepository.js';

// Specific repository interfaces
export * from './interfaces/ITodoRepository.js';
export * from './interfaces/ITaskRepository.js';
export * from './interfaces/IProjectRepository.js';

// Specification pattern
export * from './specifications/ISpecification.js';

// Repository implementations
export { TodoRepository } from './TodoRepository.new.js';

// Legacy exports (for backward compatibility during migration)
export { TodoRepository as LegacyTodoRepository } from './todo.repository.js';
export { TaskRepository as LegacyTaskRepository } from './task.repository.js';
export { ProjectRepository as LegacyProjectRepository } from './project.repository.js';

// Repository factory
export * from './RepositoryFactory.js';
