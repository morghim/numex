/**
 * Database Connection
 * SQLite database connection and management
 */

import Database from 'better-sqlite3';
import { promises as fs } from 'fs';
import path from 'path';

export class DatabaseManager {
  private db: Database.Database | null = null;
  private dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  /**
   * Initialize database connection
   */
  async initialize(): Promise<void> {
    try {
      // Ensure directory exists
      const dbDir = path.dirname(this.dbPath);
      await fs.mkdir(dbDir, { recursive: true });

      // Create database connection
      this.db = new Database(this.dbPath);

      // Enable WAL mode for better concurrency
      this.db.pragma('journal_mode = WAL');

      // Enable foreign keys
      this.db.pragma('foreign_keys = ON');

      console.log(`✅ Database initialized: ${this.dbPath}`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to initialize database: ${errorMessage}`);
    }
  }

  /**
   * Get database instance
   */
  getDatabase(): Database.Database {
    if (!this.db) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.db;
  }

  /**
   * Run migrations
   */
  async runMigrations(migrationsPath: string): Promise<void> {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    try {
      const migrationFiles = await fs.readdir(migrationsPath);
      const sqlFiles = migrationFiles
        .filter((f) => f.endsWith('.sql'))
        .sort();

      for (const file of sqlFiles) {
        const migrationSQL = await fs.readFile(
          path.join(migrationsPath, file),
          'utf-8'
        );
        
        this.db.exec(migrationSQL);
        console.log(`✅ Applied migration: ${file}`);
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Migration failed: ${errorMessage}`);
    }
  }

  /**
   * Close database connection
   */
  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

/**
 * Create database manager for a project
 */
export function createProjectDatabase(workspacePath: string): DatabaseManager {
  if (!workspacePath || typeof workspacePath !== 'string') {
    throw new Error('Invalid workspace path');
  }
  
  const dbPath = path.join(workspacePath, '.opencode', 'database.db');
  return new DatabaseManager(dbPath);
}
