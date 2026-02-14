/**
 * Base Repository Implementation
 * Abstract base class providing common CRUD operations
 */

import type * as BetterSqlite3 from 'better-sqlite3';
import {
  QueryOptions,
  PaginatedResult,
  IEntity,
  NotFoundError,
  ValidationRepositoryError,
  ValidationError,
} from './types.js';
import { IRepository } from '../interfaces/IRepository.js';

/**
 * Abstract base repository class
 * @template T - The entity type
 * @template TId - The ID type
 */
export abstract class BaseRepository<T extends IEntity<TId>, TId = string>
  implements IRepository<T, TId>
{
  constructor(
    protected readonly db: BetterSqlite3.Database,
    protected readonly tableName: string
  ) {}

  /**
   * Map database row to entity
   * Must be implemented by concrete repositories
   */
  protected abstract mapRowToEntity(row: Record<string, unknown>): T;

  /**
   * Map entity to database row
   * Must be implemented by concrete repositories
   */
  protected abstract mapEntityToRow(entity: Partial<T>): Record<string, unknown>;

  /**
   * Validate entity data
   * Override in concrete repositories for custom validation
   */
  protected validate(data: Partial<T>): ValidationError[] {
    const errors: ValidationError[] = [];

    // Basic validation - override in subclasses
    if ('id' in data && !data.id) {
      errors.push({
        field: 'id',
        message: 'ID cannot be empty',
      });
    }

    return errors;
  }

  /**
   * Generate a new ID
   * Override for custom ID generation
   */
  protected generateId(): TId {
    return `${this.tableName}-${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 11)}` as TId;
  }

  /**
   * Build WHERE clause from criteria
   */
  protected buildWhereClause(
    criteria: Partial<T>
  ): { clause: string; params: unknown[] } {
    const conditions: string[] = [];
    const params: unknown[] = [];

    Object.entries(criteria).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        const dbKey = this.camelToSnakeCase(key);
        conditions.push(`${dbKey} = ?`);
        // Convert boolean to SQLite integer (0 or 1)
        const sqlValue = typeof value === 'boolean' ? (value ? 1 : 0) : value;
        params.push(sqlValue);
      }
    });

    return {
      clause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
      params,
    };
  }

  /**
   * Build ORDER BY clause
   */
  protected buildOrderByClause(options?: QueryOptions): string {
    if (!options?.orderBy) return '';

    const column = this.camelToSnakeCase(options.orderBy);
    const direction = options.orderDirection || 'ASC';

    return `ORDER BY ${column} ${direction}`;
  }

  /**
   * Build LIMIT and OFFSET clause
   */
  protected buildPaginationClause(options?: QueryOptions): string {
    const parts: string[] = [];

    if (options?.limit) {
      parts.push(`LIMIT ${options.limit}`);
    }

    if (options?.offset) {
      parts.push(`OFFSET ${options.offset}`);
    }

    return parts.join(' ');
  }

  /**
   * Convert camelCase to snake_case
   */
  protected camelToSnakeCase(str: string): string {
    return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  }

  /**
   * Convert snake_case to camelCase
   */
  protected snakeToCamelCase(str: string): string {
    return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
  }

  // ==================== IRepository Implementation ====================

  async findById(id: TId): Promise<T | null> {
    const stmt = this.db.prepare(
      `SELECT * FROM ${this.tableName} WHERE id = ?`
    );
    const row = stmt.get(id) as Record<string, unknown> | undefined;

    return row ? this.mapRowToEntity(row) : null;
  }

  async findAll(options?: QueryOptions): Promise<T[]> {
    const orderBy = this.buildOrderByClause(options);
    const pagination = this.buildPaginationClause(options);

    const query = `SELECT * FROM ${this.tableName} ${orderBy} ${pagination}`;
    const stmt = this.db.prepare(query);
    const rows = stmt.all() as Record<string, unknown>[];

    return rows.map((row) => this.mapRowToEntity(row));
  }

  async findPaginated(options?: QueryOptions): Promise<PaginatedResult<T>> {
    const limit = options?.limit || 10;
    const offset = options?.offset || 0;
    const page = Math.floor(offset / limit) + 1;

    // Get total count
    const countStmt = this.db.prepare(
      `SELECT COUNT(*) as count FROM ${this.tableName}`
    );
    const { count } = countStmt.get() as { count: number };

    // Get paginated data
    const data = await this.findAll({ ...options, limit, offset });

    return {
      data,
      total: count,
      page,
      pageSize: limit,
      hasMore: offset + limit < count,
    };
  }

  async findOne(criteria: Partial<T>): Promise<T | null> {
    const { clause, params } = this.buildWhereClause(criteria);
    const query = `SELECT * FROM ${this.tableName} ${clause} LIMIT 1`;

    const stmt = this.db.prepare(query);
    const row = stmt.get(...params) as Record<string, unknown> | undefined;

    return row ? this.mapRowToEntity(row) : null;
  }

  async findBy(criteria: Partial<T>): Promise<T[]> {
    const { clause, params } = this.buildWhereClause(criteria);
    const query = `SELECT * FROM ${this.tableName} ${clause}`;

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as Record<string, unknown>[];

    return rows.map((row) => this.mapRowToEntity(row));
  }

  async create(data: Partial<T>): Promise<T> {
    // Validate
    const errors = this.validate(data);
    if (errors.length > 0) {
      throw new ValidationRepositoryError(errors);
    }

    // Generate ID if not provided
    const mutable = data as Record<string, unknown>;
    if (!data.id) {
      mutable.id = this.generateId();
    }

    // Add timestamps
    const now = new Date();
    mutable.createdAt = now;
    mutable.updatedAt = now;

    // Map to database row
    const row = this.mapEntityToRow(data);

    // Build insert query
    const columns = Object.keys(row);
    const placeholders = columns.map(() => '?').join(', ');
    const values = Object.values(row);

    const query = `
      INSERT INTO ${this.tableName} (${columns.join(', ')})
      VALUES (${placeholders})
    `;

    const stmt = this.db.prepare(query);
    stmt.run(...values);

    // Return created entity
    const created = await this.findById(data.id as TId);
    if (!created) {
      throw new Error('Failed to create entity');
    }

    return created;
  }

  async createMany(data: Partial<T>[]): Promise<T[]> {
    const created: T[] = [];

    // Use transaction for batch insert
    const insertMany = this.db.transaction((items: Partial<T>[]) => {
      for (const item of items) {
        const entity = this.create(item);
        created.push(entity as unknown as T);
      }
    });

    insertMany(data);

    return created;
  }

  async update(id: TId, data: Partial<T>): Promise<T | null> {
    // Check if exists
    const existing = await this.findById(id);
    if (!existing) {
      return null;
    }

    // Update timestamp
    (data as Record<string, unknown>).updatedAt = new Date();

    // Map to database row
    const row = this.mapEntityToRow(data);

    // Build update query
    const updates = Object.keys(row)
      .filter((key) => key !== 'id')
      .map((key) => `${key} = ?`)
      .join(', ');

    const values = Object.entries(row)
      .filter(([key]) => key !== 'id')
      .map(([, value]) => value);

    const query = `UPDATE ${this.tableName} SET ${updates} WHERE id = ?`;
    const stmt = this.db.prepare(query);
    stmt.run(...values, id);

    // Return updated entity
    return this.findById(id);
  }

  async updateMany(criteria: Partial<T>, data: Partial<T>): Promise<number> {
    const { clause, params } = this.buildWhereClause(criteria);

    // Update timestamp
    (data as Record<string, unknown>).updatedAt = new Date();

    // Map to database row
    const row = this.mapEntityToRow(data);

    // Build update query
    const updates = Object.keys(row).map((key) => `${key} = ?`).join(', ');
    const values = Object.values(row);

    const query = `UPDATE ${this.tableName} SET ${updates} ${clause}`;
    const stmt = this.db.prepare(query);
    const result = stmt.run(...values, ...params);

    return result.changes;
  }

  async delete(id: TId): Promise<boolean> {
    const stmt = this.db.prepare(`DELETE FROM ${this.tableName} WHERE id = ?`);
    const result = stmt.run(id);

    return result.changes > 0;
  }

  async deleteMany(criteria: Partial<T>): Promise<number> {
    const { clause, params } = this.buildWhereClause(criteria);
    const query = `DELETE FROM ${this.tableName} ${clause}`;

    const stmt = this.db.prepare(query);
    const result = stmt.run(...params);

    return result.changes;
  }

  async exists(id: TId): Promise<boolean> {
    const stmt = this.db.prepare(
      `SELECT 1 FROM ${this.tableName} WHERE id = ? LIMIT 1`
    );
    const result = stmt.get(id);

    return !!result;
  }

  async count(criteria?: Partial<T>): Promise<number> {
    let query = `SELECT COUNT(*) as count FROM ${this.tableName}`;
    let params: unknown[] = [];

    if (criteria) {
      const { clause, params: whereParams } = this.buildWhereClause(criteria);
      query += ` ${clause}`;
      params = whereParams;
    }

    const stmt = this.db.prepare(query);
    const result = stmt.get(...params) as { count: number };

    return result.count;
  }

  async raw<R = Record<string, unknown>>(query: string, params: unknown[] = []): Promise<R[]> {
    const stmt = this.db.prepare(query);
    return stmt.all(...params) as R[];
  }
}
