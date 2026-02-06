/**
 * Generic Repository Interface
 * Base interface that all repositories must implement
 */

import { QueryOptions, PaginatedResult, IEntity } from '../base/types.js';

/**
 * Generic repository interface
 * @template T - The entity type
 * @template TId - The ID type (defaults to string)
 */
export interface IRepository<T extends IEntity<TId>, TId = string> {
  /**
   * Find entity by ID
   * @param id - The entity ID
   * @returns The entity or null if not found
   */
  findById(id: TId): Promise<T | null>;

  /**
   * Find all entities matching the query options
   * @param options - Query options for filtering and pagination
   * @returns Array of entities
   */
  findAll(options?: QueryOptions): Promise<T[]>;

  /**
   * Find entities with pagination
   * @param options - Query options
   * @returns Paginated result
   */
  findPaginated(options?: QueryOptions): Promise<PaginatedResult<T>>;

  /**
   * Find one entity matching criteria
   * @param criteria - Search criteria
   * @returns The entity or null if not found
   */
  findOne(criteria: Partial<T>): Promise<T | null>;

  /**
   * Find multiple entities matching criteria
   * @param criteria - Search criteria
   * @returns Array of matching entities
   */
  findBy(criteria: Partial<T>): Promise<T[]>;

  /**
   * Create a new entity
   * @param data - Entity data
   * @returns The created entity
   */
  create(data: Partial<T>): Promise<T>;

  /**
   * Create multiple entities
   * @param data - Array of entity data
   * @returns Array of created entities
   */
  createMany(data: Partial<T>[]): Promise<T[]>;

  /**
   * Update an entity by ID
   * @param id - The entity ID
   * @param data - Updated data
   * @returns The updated entity or null if not found
   */
  update(id: TId, data: Partial<T>): Promise<T | null>;

  /**
   * Update multiple entities matching criteria
   * @param criteria - Search criteria
   * @param data - Updated data
   * @returns Number of entities updated
   */
  updateMany(criteria: Partial<T>, data: Partial<T>): Promise<number>;

  /**
   * Delete an entity by ID
   * @param id - The entity ID
   * @returns True if deleted, false if not found
   */
  delete(id: TId): Promise<boolean>;

  /**
   * Delete multiple entities matching criteria
   * @param criteria - Search criteria
   * @returns Number of entities deleted
   */
  deleteMany(criteria: Partial<T>): Promise<number>;

  /**
   * Check if entity exists by ID
   * @param id - The entity ID
   * @returns True if exists
   */
  exists(id: TId): Promise<boolean>;

  /**
   * Count entities matching criteria
   * @param criteria - Search criteria
   * @returns Number of matching entities
   */
  count(criteria?: Partial<T>): Promise<number>;

  /**
   * Execute a raw query
   * @param query - SQL query
   * @param params - Query parameters
   * @returns Query results
   */
  raw<R = Record<string, unknown>>(query: string, params?: unknown[]): Promise<R[]>;
}

/**
 * Repository with soft delete support
 */
export interface ISoftDeletableRepository<
  T extends IEntity<TId>,
  TId = string
> extends IRepository<T, TId> {
  /**
   * Soft delete an entity (sets deletedAt timestamp)
   * @param id - The entity ID
   * @returns True if soft deleted
   */
  softDelete(id: TId): Promise<boolean>;

  /**
   * Restore a soft-deleted entity
   * @param id - The entity ID
   * @returns The restored entity or null
   */
  restore(id: TId): Promise<T | null>;

  /**
   * Find all entities including soft-deleted ones
   * @param options - Query options
   * @returns Array of entities
   */
  findAllWithDeleted(options?: QueryOptions): Promise<T[]>;

  /**
   * Permanently delete a soft-deleted entity
   * @param id - The entity ID
   * @returns True if hard deleted
   */
  hardDelete(id: TId): Promise<boolean>;
}
