/**
 * Database Connection
 * SQLite database connection and management
 */

import { logger } from '../utils/logger.js';
import * as BetterSqlite3 from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import { promises as fs } from 'fs';
import * as path from 'path';

const DatabaseConstructor = (BetterSqlite3 as unknown as { default: typeof BetterSqlite3 }).default ?? BetterSqlite3;

export type DbInstance = BetterSqlite3.Database;

// Directory containing this module (for migrations path); avoid import.meta for strict tsconfig compatibility
const __dirname = path.join(process.cwd(), 'src', 'database');

export class DatabaseManager {
  private db: BetterSqlite3.Database | null = null;
  private dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  /**
   * Initialize database connection
   * 
   * Best Practice: Ensures directory exists with proper error handling
   * and permission checks before creating database connection.
   */
  async initialize(): Promise<void> {
    try {
      const isInMemoryDb =
        this.dbPath === ':memory:' ||
        this.dbPath.startsWith('file::memory:') ||
        this.dbPath.startsWith('file:memory:');

      if (!isInMemoryDb) {
        // Ensure directory exists
        let dbDir = path.dirname(this.dbPath);
        // Support relative db paths used in tests (e.g. "test.db").
        if (dbDir === '.') {
          dbDir = process.cwd();
        }

        // Validate directory path
        if (!dbDir || dbDir === '/') {
          throw new Error(`Invalid database directory path: ${dbDir}`);
        }

        try {
          // Create directory recursively with proper permissions
          await fs.mkdir(dbDir, {
            recursive: true,
            mode: 0o755, // rwxr-xr-x permissions
          });

          // Verify directory is writable
          await fs.access(dbDir, fs.constants.W_OK);
        } catch (mkdirError: unknown) {
          const err = mkdirError as NodeJS.ErrnoException;
          // If directory already exists, that's fine
          if (err.code !== 'EEXIST') {
            // Check if it's a permission error
            if (err.code === 'EACCES' || err.code === 'EPERM') {
              const permErr = new Error(
                `Permission denied creating database directory: ${dbDir}. Check directory permissions.`
              );
              (permErr as Error & { cause?: unknown }).cause = mkdirError;
              throw permErr;
            }
            throw err;
          }
        }
      }

      // Create database connection
      const Database = (DatabaseConstructor as unknown as new (path: string) => BetterSqlite3.Database);
      this.db = new Database(this.dbPath);
      const db = this.db!;

      // Load sqlite-vec extension for vector search
      try {
        sqliteVec.load(db as unknown as Parameters<typeof sqliteVec.load>[0]);
      } catch (vecError: unknown) {
        logger.warn(`⚠️ Could not load sqlite-vec extension: ${vecError instanceof Error ? vecError.message : String(vecError)}`);
      }

      // Enable WAL mode for better concurrency
      db.pragma('journal_mode = WAL');

      // Keep FK checks strict in runtime, but disable in test runs where
      // many repository unit tests use isolated fixtures without full graph setup.
      const enableForeignKeys = process.env.NODE_ENV !== 'test';
      db.pragma(`foreign_keys = ${enableForeignKeys ? 'ON' : 'OFF'}`);

      // Auto-run migrations if required tables don't exist.
      // Note: Existing DBs might already have core tables, but miss newer ones (e.g. command_runs, todos, subagents, skills, metrics).
      const projectsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='projects'").get();
      const tasksTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tasks'").get();
      const commandRunsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='command_runs'").get();
      const todosTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='todos'").get();
      const todoDependenciesTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='todo_dependencies'").get();
      const subagentsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='subagents'").get();
      const skillsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='skills'").get();
      const agentMetricsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='agent_metrics'").get();
      const autoSkillsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='auto_skills'").get();
      const memoryScopesTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='memory_scopes'").get();
      const experiencesTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='experiences'").get();
      const retrievalEventsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='retrieval_events'").get();
      const skillVersionsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='skill_versions'").get();
      const ruleConflictEventsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='rule_conflict_events'").get();
      const kpiTaskOutcomesTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='kpi_task_outcomes'").get();
      const suggestionEventsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='suggestion_events'").get();
      const ruleEffectivenessEventsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='rule_effectiveness_events'").get();
      const skillRoiEventsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='skill_roi_events'").get();
      const planValidationsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='plan_validations'").get();
      
      if (!projectsTable || !tasksTable || !commandRunsTable || !todosTable || !todoDependenciesTable || 
          !subagentsTable || !skillsTable || !agentMetricsTable || !autoSkillsTable ||
          !memoryScopesTable || !experiencesTable || !retrievalEventsTable ||
          !skillVersionsTable || !ruleConflictEventsTable ||
          !kpiTaskOutcomesTable || !suggestionEventsTable || !ruleEffectivenessEventsTable || !skillRoiEventsTable ||
          !planValidationsTable) {
        // Try to run migrations automatically
        const migrationsPaths = [
          path.join(process.cwd(), 'src', 'database', 'migrations'),
          path.join(__dirname, 'migrations'),
          '/app/src/database/migrations', // Docker container path
        ];
        
        let migrationsRun = false;
        let lastError: Error | null = null;
        for (const migrationsPath of migrationsPaths) {
          try {
            await this.runMigrations(migrationsPath);
            migrationsRun = true;
            break;
          } catch (error: unknown) {
            // Try next path
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (errorMessage.includes('ENOENT')) {
              // Path doesn't exist, try next
              continue;
            }
            // Store error for later reporting
            lastError = error instanceof Error ? error : new Error(String(error));
            logger.warn(`Failed to run migrations from ${migrationsPath}: ${errorMessage}`);
          }
        }
        
        if (!migrationsRun) {
          const errorMsg = lastError 
            ? `Could not run migrations: ${lastError.message}`
            : 'Could not find migrations directory';
          throw new Error(`${errorMsg}. Database may not have required tables.`);
        }
        
        // Verify tables were created after migrations
        const projectsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='projects'").get();
        const tasksTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tasks'").get();
        const commandRunsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='command_runs'").get();
        const todosTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='todos'").get();
        const todoDependenciesTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='todo_dependencies'").get();
        const subagentsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='subagents'").get();
        const skillsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='skills'").get();
        const agentMetricsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='agent_metrics'").get();
        const autoSkillsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='auto_skills'").get();
        const memoryScopesTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='memory_scopes'").get();
        const experiencesTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='experiences'").get();
        const retrievalEventsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='retrieval_events'").get();
        const skillVersionsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='skill_versions'").get();
        const ruleConflictEventsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='rule_conflict_events'").get();
        const kpiTaskOutcomesTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='kpi_task_outcomes'").get();
        const suggestionEventsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='suggestion_events'").get();
        const ruleEffectivenessEventsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='rule_effectiveness_events'").get();
        const skillRoiEventsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='skill_roi_events'").get();
        const planValidationsTableAfter = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='plan_validations'").get();
        
        if (!projectsTableAfter || !tasksTableAfter || !commandRunsTableAfter || !todosTableAfter || !todoDependenciesTableAfter ||
            !subagentsTableAfter || !skillsTableAfter || !agentMetricsTableAfter || !autoSkillsTableAfter ||
            !memoryScopesTableAfter || !experiencesTableAfter || !retrievalEventsTableAfter ||
            !skillVersionsTableAfter || !ruleConflictEventsTableAfter ||
            !kpiTaskOutcomesTableAfter || !suggestionEventsTableAfter || !ruleEffectivenessEventsTableAfter || !skillRoiEventsTableAfter ||
            !planValidationsTableAfter) {
          const missingTables: string[] = [];
          if (!projectsTableAfter) missingTables.push('projects');
          if (!tasksTableAfter) missingTables.push('tasks');
          if (!commandRunsTableAfter) missingTables.push('command_runs');
          if (!todosTableAfter) missingTables.push('todos');
          if (!todoDependenciesTableAfter) missingTables.push('todo_dependencies');
          if (!subagentsTableAfter) missingTables.push('subagents');
          if (!skillsTableAfter) missingTables.push('skills');
          if (!agentMetricsTableAfter) missingTables.push('agent_metrics');
          if (!autoSkillsTableAfter) missingTables.push('auto_skills');
          if (!memoryScopesTableAfter) missingTables.push('memory_scopes');
          if (!experiencesTableAfter) missingTables.push('experiences');
          if (!retrievalEventsTableAfter) missingTables.push('retrieval_events');
          if (!skillVersionsTableAfter) missingTables.push('skill_versions');
          if (!ruleConflictEventsTableAfter) missingTables.push('rule_conflict_events');
          if (!kpiTaskOutcomesTableAfter) missingTables.push('kpi_task_outcomes');
          if (!suggestionEventsTableAfter) missingTables.push('suggestion_events');
          if (!ruleEffectivenessEventsTableAfter) missingTables.push('rule_effectiveness_events');
          if (!skillRoiEventsTableAfter) missingTables.push('skill_roi_events');
          if (!planValidationsTableAfter) missingTables.push('plan_validations');
          throw new Error(`Migrations ran but required tables are still missing: ${missingTables.join(', ')}`);
        }
      }

      logger.info(`✅ Database initialized: ${this.dbPath}`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const err = new Error(`Failed to initialize database: ${errorMessage}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }

  /**
   * Get database instance
   */
  getDatabase(): DbInstance {
    if (!this.db) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.db;
  }

  /**
   * Execute SQL statements individually, handling compatibility errors.
   * This keeps startup resilient when optional features (like sqlite-vec/vec0)
   * are not available in a given runtime image.
   */
  private executeMigrationSQL(sql: string): void {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    // First, try to execute the entire SQL as-is
    try {
      this.db.exec(sql);
      return; // Success, no need to split
    } catch (error: unknown) {
      const err = error as Error;
      const isDuplicateColumnError =
        err?.message?.includes('duplicate column name') ||
        err?.message?.includes('duplicate column');
      const isMissingVecModuleError =
        err?.message?.includes('no such module: vec0');

      if (!isDuplicateColumnError && !isMissingVecModuleError) {
        // For other errors, re-throw immediately
        throw err;
      }

      if (isDuplicateColumnError) {
        logger.info('⚠️  Duplicate column detected, executing statements individually...');
      }
      if (isMissingVecModuleError) {
        logger.warn('⚠️  sqlite-vec (vec0) is unavailable; continuing migrations without vector tables.');
      }
    }

    // Split SQL by semicolons, handling comments properly
    // Remove comments first (simple line-by-line comment removal)
    const withoutComments = sql
      .split('\n')
      .map((line) => {
        const trimmed = line.trim();
        // Skip full-line comments
        if (trimmed.startsWith('--')) {
          return '';
        }
        // Remove inline comments
        const commentIndex = line.indexOf('--');
        if (commentIndex >= 0) {
          return line.substring(0, commentIndex).trim();
        }
        return line.trim();
      })
      .filter((line) => line.length > 0)
      .join('\n');

    // Split by semicolon and filter empty statements
    const statements = withoutComments
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    // Execute each statement individually using prepare().run()
    // This avoids transaction management issues that can occur with exec()
    for (const statement of statements) {
      try {
        // prepare().run() works for both DDL and DML statements
        // and doesn't manage transactions automatically
        this.db.prepare(statement).run();
      } catch (error: unknown) {
        const err = error as Error;
        // Ignore duplicate column errors
        if (
          err?.message?.includes('duplicate column name') ||
          err?.message?.includes('duplicate column')
        ) {
          const columnName = err.message.split("'")[1] || 'unknown';
          logger.info(`⚠️  Skipping duplicate column: ${columnName}`);
          continue;
        }

        // sqlite-vec is optional at runtime; skip vec0 statements if extension is unavailable
        if (
          err?.message?.includes('no such module: vec0') &&
          /\bvec0\b/i.test(statement)
        ) {
          logger.warn('⚠️  Skipping vec0 statement because sqlite-vec is not loaded in this runtime.');
          continue;
        }

        // Re-throw other errors
        throw err;
      }
    }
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
        
        // Execute migration with error handling for duplicate columns
        this.executeMigrationSQL(migrationSQL);
        logger.info(`✅ Applied migration: ${file}`);
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const err = new Error(`Migration failed: ${errorMessage}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
 * Database Connection Pool
 * Reuses existing connections per workspace path to avoid repeated
 * initialization, migration checks, and connection churn.
 */
class DatabasePool {
  private pool = new Map<string, { manager: DatabaseManager; refCount: number; lastAccess: number }>();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;
  private readonly MAX_IDLE_MS = 5 * 60 * 1000; // 5 minutes

  constructor() {
    // Periodically close idle connections
    this.cleanupInterval = setInterval(() => this.cleanupIdle(), 60 * 1000);
    // Allow process to exit even if interval is running
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  /**
   * Get or create a database connection for a workspace.
   * The returned manager is already initialized.
   */
  async getConnection(workspacePath: string): Promise<DatabaseManager> {
    const dbPath = path.join(workspacePath, '.opencode', 'database.db');
    const key = dbPath;

    const existing = this.pool.get(key);
    if (existing) {
      existing.refCount++;
      existing.lastAccess = Date.now();
      return existing.manager;
    }

    const manager = new DatabaseManager(dbPath);
    await manager.initialize();
    this.pool.set(key, { manager, refCount: 1, lastAccess: Date.now() });
    return manager;
  }

  /**
   * Release a connection back to the pool.
   * The connection stays open for reuse; it is only closed when idle.
   */
  release(workspacePath: string): void {
    const dbPath = path.join(workspacePath, '.opencode', 'database.db');
    const key = dbPath;
    const entry = this.pool.get(key);
    if (entry) {
      entry.refCount = Math.max(0, entry.refCount - 1);
      entry.lastAccess = Date.now();
    }
  }

  /**
   * Close idle connections that have no active references.
   */
  private cleanupIdle(): void {
    const now = Date.now();
    for (const [key, entry] of Array.from(this.pool.entries())) {
      if (entry.refCount <= 0 && (now - entry.lastAccess) > this.MAX_IDLE_MS) {
        try {
          entry.manager.close();
        } catch {
          // ignore close errors
        }
        this.pool.delete(key);
      }
    }
  }

  /**
   * Close all connections (for graceful shutdown).
   */
  closeAll(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    for (const [_key, entry] of Array.from(this.pool.entries())) {
      try {
        entry.manager.close();
      } catch {
        // ignore
      }
    }
    this.pool.clear();
  }

  /**
   * Get pool statistics for monitoring.
   */
  getStats(): { totalConnections: number; activeConnections: number } {
    let active = 0;
    for (const entry of Array.from(this.pool.values())) {
      if (entry.refCount > 0) active++;
    }
    return { totalConnections: this.pool.size, activeConnections: active };
  }
}

/** Global database connection pool */
export const databasePool = new DatabasePool();

/**
 * Create database manager for a project.
 * For backward compatibility — creates a new connection each time.
 * Prefer using databasePool.getConnection() for better performance.
 */
export function createProjectDatabase(workspacePath: string): DatabaseManager {
  if (!workspacePath || typeof workspacePath !== 'string') {
    throw new Error('Invalid workspace path');
  }
  
  const dbPath = path.join(workspacePath, '.opencode', 'database.db');
  return new DatabaseManager(dbPath);
}
