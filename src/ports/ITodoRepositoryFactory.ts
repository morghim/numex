/**
 * Port: Obtain a todo repository for a given workspace.
 * Implemented via createProjectDatabase + RepositoryFactory or direct TodoRepository.
 * Allows tests to inject in-memory or mock repositories.
 */

import type { ITodoRepository } from '../database/repositories/interfaces/ITodoRepository.js';

export interface ITodoRepositoryFactory {
  /**
   * Get a todo repository for the given workspace path.
   * Caller is responsible for initializing/closing the DB if required.
   */
  getTodoRepository(workspacePath: string): Promise<ITodoRepository>;
}
