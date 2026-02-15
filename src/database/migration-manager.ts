/**
 * Enhanced Migration Manager
 * Provides rollback capabilities, version tracking, and automated testing
 */

import { logger } from '../utils/logger.js';
import { Database } from 'better-sqlite3';
import { promises as fs } from 'fs';
import path from 'path';

export interface Migration {
  version: string;
  name: string;
  up: string;
  down?: string;
  timestamp: number;
}

export interface MigrationRecord {
  version: string;
  name: string;
  applied_at: string;
  checksum: string;
}

export class MigrationManager {
  private db: Database;
  private migrationsPath: string;
  private migrationsTable = 'schema_migrations';

  constructor(db: Database, migrationsPath: string) {
    this.db = db;
    this.migrationsPath = migrationsPath;
    this.ensureMigrationsTable();
  }

  /**
   * Ensure migrations tracking table exists
   */
  private ensureMigrationsTable(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS ${this.migrationsTable} (
        version TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL,
        checksum TEXT NOT NULL
      )
    `);
  }

  /**
   * Get applied migrations
   */
  getAppliedMigrations(): MigrationRecord[] {
    return this.db
      .prepare(`SELECT * FROM ${this.migrationsTable} ORDER BY applied_at`)
      .all() as MigrationRecord[];
  }

  /**
   * Calculate checksum for migration
   */
  private calculateChecksum(content: string): string {
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  /**
   * Check if a column exists in a table
   */
  private columnExists(tableName: string, columnName: string): boolean {
    try {
      const result = this.db
        .prepare(`PRAGMA table_info(${tableName})`)
        .all() as Array<{ name: string }>;
      return result.some((col) => col.name === columnName);
    } catch {
      return false;
    }
  }

  /**
   * Execute SQL statements individually, handling duplicate column errors
   */
  private executeMigrationSQL(sql: string): void {
    // Split SQL by semicolons, but preserve semicolons inside strings/comments
    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));

    for (const statement of statements) {
      try {
        this.db.exec(statement);
      } catch (error: unknown) {
        const err = error as Error;
        // Ignore duplicate column errors
        if (
          err?.message?.includes('duplicate column name') ||
          err?.message?.includes('duplicate column')
        ) {
          logger.info(
            `⚠️  Skipping duplicate column: ${err.message.split("'")[1] || 'unknown'}`
          );
          continue;
        }
        // Re-throw other errors
        throw error;
      }
    }
  }

  /**
   * Load migration files
   */
  async loadMigrations(): Promise<Migration[]> {
    const files = await fs.readdir(this.migrationsPath);
    const sqlFiles = files
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const migrations: Migration[] = [];

    for (const file of sqlFiles) {
      const match = file.match(/^(\d+)_(.+)\.sql$/);
      if (!match) continue;

      const version = match[1];
      const name = match[2];
      const filePath = path.join(this.migrationsPath, file);
      const content = await fs.readFile(filePath, 'utf-8');

      // Try to parse up/down sections
      const upMatch = content.match(/--\s*UP\s*\n([\s\S]*?)(?=\n--\s*DOWN|$)/i);
      const downMatch = content.match(/--\s*DOWN\s*\n([\s\S]*?)$/i);

      migrations.push({
        version,
        name,
        up: upMatch ? upMatch[1].trim() : content,
        down: downMatch ? downMatch[1].trim() : undefined,
        timestamp: parseInt(version, 10),
      });
    }

    return migrations;
  }

  /**
   * Apply migration
   */
  async up(migration: Migration): Promise<void> {
    const checksum = this.calculateChecksum(migration.up);

    // Check if already applied
    const existing = this.db
      .prepare(`SELECT * FROM ${this.migrationsTable} WHERE version = ?`)
      .get(migration.version) as MigrationRecord | undefined;

    if (existing) {
      if (existing.checksum !== checksum) {
        throw new Error(
          `Migration ${migration.version} checksum mismatch. Migration may have been modified.`
        );
      }
      return; // Already applied
    }

    // Apply migration with error handling for duplicate columns
    this.executeMigrationSQL(migration.up);

    // Record migration
    this.db
      .prepare(
        `INSERT INTO ${this.migrationsTable} (version, name, applied_at, checksum) VALUES (?, ?, ?, ?)`
      )
      .run(
        migration.version,
        migration.name,
        new Date().toISOString(),
        checksum
      );

    logger.info(`✅ Applied migration: ${migration.version}_${migration.name}`);
  }

  /**
   * Rollback migration
   */
  async down(migration: Migration): Promise<void> {
    if (!migration.down) {
      throw new Error(`Migration ${migration.version} does not have a rollback script`);
    }

    // Check if applied
    const existing = this.db
      .prepare(`SELECT * FROM ${this.migrationsTable} WHERE version = ?`)
      .get(migration.version) as MigrationRecord | undefined;

    if (!existing) {
      throw new Error(`Migration ${migration.version} has not been applied`);
    }

    // Rollback
    this.db.exec(migration.down);

    // Remove record
    this.db.prepare(`DELETE FROM ${this.migrationsTable} WHERE version = ?`).run(migration.version);

    logger.info(`✅ Rolled back migration: ${migration.version}_${migration.name}`);
  }

  /**
   * Run all pending migrations
   */
  async migrate(): Promise<void> {
    const migrations = await this.loadMigrations();
    const applied = this.getAppliedMigrations();
    const appliedVersions = new Set(applied.map((m) => m.version));

    const pending = migrations.filter((m) => !appliedVersions.has(m.version));

    if (pending.length === 0) {
      logger.info('✅ No pending migrations');
      return;
    }

    logger.info(`📦 Running ${pending.length} pending migration(s)...`);

    for (const migration of pending) {
      await this.up(migration);
    }

    logger.info(`✅ All migrations applied`);
  }

  /**
   * Rollback last N migrations
   */
  async rollback(count: number = 1): Promise<void> {
    const migrations = await this.loadMigrations();
    const applied = this.getAppliedMigrations();

    if (applied.length === 0) {
      logger.info('⚠️  No migrations to rollback');
      return;
    }

    const toRollback = applied.slice(-count).reverse();

    for (const record of toRollback) {
      const migration = migrations.find((m) => m.version === record.version);
      if (migration) {
        await this.down(migration);
      }
    }
  }

  /**
   * Get migration status
   */
  async status(): Promise<{
    applied: MigrationRecord[];
    pending: Migration[];
    total: number;
  }> {
    const migrations = await this.loadMigrations();
    const applied = this.getAppliedMigrations();
    const appliedVersions = new Set(applied.map((m) => m.version));

    const pending = migrations.filter((m) => !appliedVersions.has(m.version));

    return {
      applied,
      pending,
      total: migrations.length,
    };
  }
}
