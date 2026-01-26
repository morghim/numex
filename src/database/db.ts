/**
 * Database Connection
 * SQLite database connection and management
 */

import Database from 'better-sqlite3';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class DatabaseManager {
  private db: Database.Database | null = null;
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
      // Ensure directory exists
      const dbDir = path.dirname(this.dbPath);
      
      // Validate directory path
      if (!dbDir || dbDir === '.' || dbDir === '/') {
        throw new Error(`Invalid database directory path: ${dbDir}`);
      }
      
      try {
        // Create directory recursively with proper permissions
        await fs.mkdir(dbDir, { 
          recursive: true,
          mode: 0o755  // rwxr-xr-x permissions
        });
        
        // Verify directory is writable
        await fs.access(dbDir, fs.constants.W_OK);
      } catch (mkdirError: any) {
        // If directory already exists, that's fine
        if (mkdirError.code !== 'EEXIST') {
          // Check if it's a permission error
          if (mkdirError.code === 'EACCES' || mkdirError.code === 'EPERM') {
            throw new Error(`Permission denied creating database directory: ${dbDir}. Check directory permissions.`);
          }
          throw mkdirError;
        }
      }

      // Create database connection
      this.db = new Database(this.dbPath);

      // Enable WAL mode for better concurrency
      this.db.pragma('journal_mode = WAL');

      // Enable foreign keys
      this.db.pragma('foreign_keys = ON');

      // Auto-run migrations if required tables don't exist.
      // Note: Existing DBs might already have core tables, but miss newer ones (e.g. command_runs, todos, subagents, skills, metrics).
      const projectsTable = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='projects'").get();
      const tasksTable = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tasks'").get();
      const commandRunsTable = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='command_runs'").get();
      const todosTable = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='todos'").get();
      const todoDependenciesTable = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='todo_dependencies'").get();
      const subagentsTable = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='subagents'").get();
      const skillsTable = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='skills'").get();
      const agentMetricsTable = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='agent_metrics'").get();
      
      if (!projectsTable || !tasksTable || !commandRunsTable || !todosTable || !todoDependenciesTable || 
          !subagentsTable || !skillsTable || !agentMetricsTable) {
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
            console.warn(`Failed to run migrations from ${migrationsPath}: ${errorMessage}`);
          }
        }
        
        if (!migrationsRun) {
          const errorMsg = lastError 
            ? `Could not run migrations: ${lastError.message}`
            : 'Could not find migrations directory';
          throw new Error(`${errorMsg}. Database may not have required tables.`);
        }
        
        // Verify tables were created after migrations
        const projectsTableAfter = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='projects'").get();
        const tasksTableAfter = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tasks'").get();
        const commandRunsTableAfter = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='command_runs'").get();
        const todosTableAfter = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='todos'").get();
        const todoDependenciesTableAfter = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='todo_dependencies'").get();
        const subagentsTableAfter = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='subagents'").get();
        const skillsTableAfter = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='skills'").get();
        const agentMetricsTableAfter = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='agent_metrics'").get();
        
        if (!projectsTableAfter || !tasksTableAfter || !commandRunsTableAfter || !todosTableAfter || !todoDependenciesTableAfter ||
            !subagentsTableAfter || !skillsTableAfter || !agentMetricsTableAfter) {
          const missingTables: string[] = [];
          if (!projectsTableAfter) missingTables.push('projects');
          if (!tasksTableAfter) missingTables.push('tasks');
          if (!commandRunsTableAfter) missingTables.push('command_runs');
          if (!todosTableAfter) missingTables.push('todos');
          if (!todoDependenciesTableAfter) missingTables.push('todo_dependencies');
          if (!subagentsTableAfter) missingTables.push('subagents');
          if (!skillsTableAfter) missingTables.push('skills');
          if (!agentMetricsTableAfter) missingTables.push('agent_metrics');
          throw new Error(`Migrations ran but required tables are still missing: ${missingTables.join(', ')}`);
        }
      }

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
