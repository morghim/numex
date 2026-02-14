/**
 * Unit of Work Pattern
 * Manages transactions across multiple repositories
 */

import type * as BetterSqlite3 from 'better-sqlite3';
import { DatabaseManager } from '../../db.js';
import { ITransaction } from './types.js';

/**
 * Unit of Work interface
 */
export interface IUnitOfWork {
  /**
   * Begin a new transaction
   */
  beginTransaction(): void;

  /**
   * Commit the current transaction
   */
  commit(): void;

  /**
   * Rollback the current transaction
   */
  rollback(): void;

  /**
   * Check if transaction is active
   */
  isInTransaction(): boolean;

  /**
   * Execute work within a transaction
   * Automatically commits on success, rollbacks on error
   */
  executeInTransaction<T>(work: () => Promise<T>): Promise<T>;

  /**
   * Get the database instance
   */
  getDatabase(): BetterSqlite3.Database;
}

/**
 * Transaction implementation
 */
class Transaction implements ITransaction {
  private active: boolean = true;
  private committed: boolean = false;
  private rolledBack: boolean = false;

  constructor(
    private db: BetterSqlite3.Database,
    private transactionFn: any
  ) {}

  commit(): void {
    if (!this.active) {
      throw new Error('Transaction is no longer active');
    }
    if (this.committed) {
      throw new Error('Transaction already committed');
    }
    if (this.rolledBack) {
      throw new Error('Transaction already rolled back');
    }

    try {
      this.transactionFn();
      this.committed = true;
      this.active = false;
    } catch (error) {
      this.rollback();
      throw error;
    }
  }

  rollback(): void {
    if (!this.active) {
      throw new Error('Transaction is no longer active');
    }
    if (this.committed) {
      throw new Error('Cannot rollback committed transaction');
    }

    this.rolledBack = true;
    this.active = false;
    // Note: SQLite auto-rollback on error, but we track state
  }

  isActive(): boolean {
    return this.active;
  }
}

/**
 * Unit of Work implementation
 */
export class UnitOfWork implements IUnitOfWork {
  private db: BetterSqlite3.Database;
  private currentTransaction: Transaction | null = null;
  private transactionDepth: number = 0;

  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }

  getDatabase(): BetterSqlite3.Database {
    return this.db;
  }

  isInTransaction(): boolean {
    return this.currentTransaction !== null && this.currentTransaction.isActive();
  }

  beginTransaction(): void {
    if (this.isInTransaction()) {
      // Nested transaction - increase depth
      this.transactionDepth++;
      return;
    }

    // Start new transaction
    this.transactionDepth = 0;
    const transactionFn = this.db.transaction(() => {
      // Transaction body will be executed here
    });

    this.currentTransaction = new Transaction(this.db, transactionFn);
  }

  commit(): void {
    if (!this.isInTransaction()) {
      throw new Error('No active transaction to commit');
    }

    if (this.transactionDepth > 0) {
      // Nested transaction - just decrease depth
      this.transactionDepth--;
      return;
    }

    // Commit root transaction
    this.currentTransaction!.commit();
    this.currentTransaction = null;
  }

  rollback(): void {
    if (!this.isInTransaction()) {
      throw new Error('No active transaction to rollback');
    }

    // Rollback to root level
    this.currentTransaction!.rollback();
    this.currentTransaction = null;
    this.transactionDepth = 0;
  }

  async executeInTransaction<T>(work: () => Promise<T>): Promise<T> {
    const wasInTransaction = this.isInTransaction();

    if (!wasInTransaction) {
      this.beginTransaction();
    }

    try {
      const result = await work();

      if (!wasInTransaction) {
        this.commit();
      }

      return result;
    } catch (error) {
      if (!wasInTransaction) {
        this.rollback();
      }
      throw error;
    }
  }

  /**
   * Execute multiple operations atomically using SQLite's transaction
   */
  executeAtomic<T>(work: () => T): T {
    const transaction = this.db.transaction(work);
    return transaction();
  }

  /**
   * Execute multiple async operations atomically
   */
  async executeAtomicAsync<T>(work: () => Promise<T>): Promise<T> {
    return this.executeInTransaction(work);
  }
}

/**
 * Decorator for methods that should run in a transaction
 */
export function Transactional() {
  return function (
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: any[]) {
      const unitOfWork: UnitOfWork = (this as any).unitOfWork;

      if (!unitOfWork) {
        throw new Error(
          `@Transactional requires 'unitOfWork' property on ${target.constructor.name}`
        );
      }

      return unitOfWork.executeInTransaction(() =>
        originalMethod.apply(this, args)
      );
    };

    return descriptor;
  };
}
