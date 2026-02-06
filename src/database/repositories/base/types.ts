/**
 * Base Repository Types
 * Common types and interfaces used across all repositories
 */

/**
 * Query options for pagination and filtering
 */
export interface QueryOptions {
  limit?: number;
  offset?: number;
  orderBy?: string;
  orderDirection?: 'ASC' | 'DESC';
  filters?: Record<string, unknown>;
}

/**
 * Paginated result wrapper
 */
export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/**
 * Transaction interface for database operations
 */
export interface ITransaction {
  commit(): void;
  rollback(): void;
  isActive(): boolean;
}

/**
 * Base entity interface - all entities must have an ID
 */
export interface IEntity<TId = string> {
  id: TId;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Result wrapper for operations that may fail
 */
export type Result<T, E = Error> =
  | { success: true; data: T }
  | { success: false; error: E };

/**
 * Async result wrapper
 */
export type AsyncResult<T, E = Error> = Promise<Result<T, E>>;

/**
 * Validation error details
 */
export interface ValidationError {
  field: string;
  message: string;
  value?: unknown;
}

/**
 * Repository error types
 */
export class RepositoryError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'RepositoryError';
  }
}

export class NotFoundError extends RepositoryError {
  constructor(entity: string, id: unknown) {
    super(`${entity} with ID ${id} not found`, 'NOT_FOUND', { entity, id });
    this.name = 'NotFoundError';
  }
}

export class ValidationRepositoryError extends RepositoryError {
  constructor(errors: ValidationError[]) {
    super('Validation failed', 'VALIDATION_ERROR', { errors });
    this.name = 'ValidationRepositoryError';
  }
}

export class DuplicateError extends RepositoryError {
  constructor(entity: string, field: string, value: unknown) {
    super(
      `${entity} with ${field} '${value}' already exists`,
      'DUPLICATE',
      { entity, field, value }
    );
    this.name = 'DuplicateError';
  }
}

/**
 * Soft delete interface
 */
export interface ISoftDeletable {
  deletedAt?: Date | null;
  isDeleted?: boolean;
}

/**
 * Audit trail interface
 */
export interface IAuditable {
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string;
  updatedBy?: string;
}
