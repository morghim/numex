/// <reference path="../../../vitest.d.ts" />
/**
 * Base Repository Tests
 * Test suite for BaseRepository functionality
 */
/// <reference path="../../../vitest.d.ts" />

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type * as BetterSqlite3 from 'better-sqlite3';
import * as BetterSqlite3Value from 'better-sqlite3';
const DatabaseConstructor = (BetterSqlite3Value as unknown as { default: typeof BetterSqlite3Value }).default ?? BetterSqlite3Value;
import { BaseRepository } from '../base/BaseRepository';
import { IEntity, ValidationError } from '../base/types';

// Test entity
interface TestEntity extends IEntity<string> {
  id: string;
  name: string;
  email: string;
  age: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Test repository implementation
class TestRepository extends BaseRepository<TestEntity, string> {
  protected mapRowToEntity(row: any): TestEntity {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      age: row.age,
      active: Boolean(row.active),
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  protected mapEntityToRow(entity: Partial<TestEntity>): any {
    const row: any = {};
    if (entity.id) row.id = entity.id;
    if (entity.name) row.name = entity.name;
    if (entity.email) row.email = entity.email;
    if (entity.age !== undefined) row.age = entity.age;
    if (entity.active !== undefined) row.active = entity.active ? 1 : 0;
    if (entity.createdAt) row.created_at = entity.createdAt.toISOString();
    if (entity.updatedAt) row.updated_at = entity.updatedAt.toISOString();
    return row;
  }

  protected validate(data: Partial<TestEntity>): ValidationError[] {
    const errors = super.validate(data);

    if ('email' in data && data.email && !data.email.includes('@')) {
      errors.push({
        field: 'email',
        message: 'Invalid email format',
        value: data.email,
      });
    }

    if ('age' in data && data.age !== undefined && data.age < 0) {
      errors.push({
        field: 'age',
        message: 'Age must be positive',
        value: data.age,
      });
    }

    return errors;
  }
}

describe('BaseRepository', () => {
  let db: BetterSqlite3.Database;
  let repository: TestRepository;

  beforeEach(() => {
    // Create in-memory database
    db = new DatabaseConstructor(':memory:');

    // Create test table
    db.exec(`
      CREATE TABLE test_entities (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        age INTEGER NOT NULL,
        active INTEGER DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    repository = new TestRepository(db, 'test_entities');
  });

  afterEach(() => {
    db.close();
  });

  describe('create', () => {
    it('should create a new entity', async () => {
      const entity = await repository.create({
        name: 'John Doe',
        email: 'john@example.com',
        age: 30,
        active: true,
      });

      expect(entity.id).toBeDefined();
      expect(entity.name).toBe('John Doe');
      expect(entity.email).toBe('john@example.com');
      expect(entity.age).toBe(30);
      expect(entity.active).toBe(true);
      expect(entity.createdAt).toBeInstanceOf(Date);
      expect(entity.updatedAt).toBeInstanceOf(Date);
    });

    it('should validate entity before creation', async () => {
      await expect(
        repository.create({
          name: 'John Doe',
          email: 'invalid-email',
          age: 30,
        })
      ).rejects.toThrow('Validation failed');
    });

    it('should reject negative age', async () => {
      await expect(
        repository.create({
          name: 'John Doe',
          email: 'john@example.com',
          age: -5,
        })
      ).rejects.toThrow();
    });
  });

  describe('findById', () => {
    it('should find entity by ID', async () => {
      const created = await repository.create({
        name: 'John Doe',
        email: 'john@example.com',
        age: 30,
      });

      const found = await repository.findById(created.id);

      expect(found).toBeDefined();
      expect(found?.id).toBe(created.id);
      expect(found?.name).toBe('John Doe');
    });

    it('should return null for non-existent ID', async () => {
      const found = await repository.findById('non-existent-id');
      expect(found).toBeNull();
    });
  });

  describe('findAll', () => {
    it('should find all entities', async () => {
      await repository.create({
        name: 'John Doe',
        email: 'john@example.com',
        age: 30,
      });
      await repository.create({
        name: 'Jane Smith',
        email: 'jane@example.com',
        age: 25,
      });

      const all = await repository.findAll();

      expect(all).toHaveLength(2);
    });

    it('should respect limit and offset', async () => {
      for (let i = 0; i < 10; i++) {
        await repository.create({
          name: `User ${i}`,
          email: `user${i}@example.com`,
          age: 20 + i,
        });
      }

      const page1 = await repository.findAll({ limit: 5, offset: 0 });
      const page2 = await repository.findAll({ limit: 5, offset: 5 });

      expect(page1).toHaveLength(5);
      expect(page2).toHaveLength(5);
      expect(page1[0].id).not.toBe(page2[0].id);
    });

    it('should support ordering', async () => {
      await repository.create({
        name: 'Charlie',
        email: 'charlie@example.com',
        age: 35,
      });
      await repository.create({
        name: 'Alice',
        email: 'alice@example.com',
        age: 25,
      });
      await repository.create({
        name: 'Bob',
        email: 'bob@example.com',
        age: 30,
      });

      const ordered = await repository.findAll({
        orderBy: 'name',
        orderDirection: 'ASC',
      });

      expect(ordered[0].name).toBe('Alice');
      expect(ordered[1].name).toBe('Bob');
      expect(ordered[2].name).toBe('Charlie');
    });
  });

  describe('findPaginated', () => {
    it('should return paginated results', async () => {
      for (let i = 0; i < 25; i++) {
        await repository.create({
          name: `User ${i}`,
          email: `user${i}@example.com`,
          age: 20 + i,
        });
      }

      const result = await repository.findPaginated({ limit: 10, offset: 0 });

      expect(result.data).toHaveLength(10);
      expect(result.total).toBe(25);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(10);
      expect(result.hasMore).toBe(true);
    });
  });

  describe('update', () => {
    it('should update entity', async () => {
      const created = await repository.create({
        name: 'John Doe',
        email: 'john@example.com',
        age: 30,
      });

      const updated = await repository.update(created.id, {
        name: 'John Updated',
        age: 31,
      });

      expect(updated?.name).toBe('John Updated');
      expect(updated?.age).toBe(31);
      expect(updated?.email).toBe('john@example.com'); // Unchanged
    });

    it('should return null for non-existent entity', async () => {
      const result = await repository.update('non-existent', { name: 'Test' });
      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete entity', async () => {
      const created = await repository.create({
        name: 'John Doe',
        email: 'john@example.com',
        age: 30,
      });

      const deleted = await repository.delete(created.id);
      expect(deleted).toBe(true);

      const found = await repository.findById(created.id);
      expect(found).toBeNull();
    });

    it('should return false for non-existent entity', async () => {
      const result = await repository.delete('non-existent');
      expect(result).toBe(false);
    });
  });

  describe('exists', () => {
    it('should return true for existing entity', async () => {
      const created = await repository.create({
        name: 'John Doe',
        email: 'john@example.com',
        age: 30,
      });

      const exists = await repository.exists(created.id);
      expect(exists).toBe(true);
    });

    it('should return false for non-existent entity', async () => {
      const exists = await repository.exists('non-existent');
      expect(exists).toBe(false);
    });
  });

  describe('count', () => {
    it('should count all entities', async () => {
      await repository.create({
        name: 'User 1',
        email: 'user1@example.com',
        age: 25,
      });
      await repository.create({
        name: 'User 2',
        email: 'user2@example.com',
        age: 30,
      });

      const count = await repository.count();
      expect(count).toBe(2);
    });

    it('should count with criteria', async () => {
      await repository.create({
        name: 'User 1',
        email: 'user1@example.com',
        age: 25,
        active: true,
      });
      await repository.create({
        name: 'User 2',
        email: 'user2@example.com',
        age: 30,
        active: false,
      });

      const activeCount = await repository.count({ active: true } as any);
      expect(activeCount).toBe(1);
    });
  });
});
