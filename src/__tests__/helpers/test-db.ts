/**
 * Test Database Helper
 * Creates temporary databases for testing
 */

import * as path from 'path';
import { promises as fs } from 'fs';
import { createProjectDatabase, DatabaseManager } from '../../database/db';

export class TestDatabase {
  private workspacePath: string;
  private dbManager: DatabaseManager | null = null;

  constructor(workspacePath: string, testName: string) {
    // Store workspace path - database will be created at workspacePath/.opencode/database.db
    // This matches how createProjectDatabase works in the actual code
    this.workspacePath = workspacePath;
  }

  async initialize(): Promise<DatabaseManager> {
    // Use the same path structure as createProjectDatabase
    // This ensures activities can find the database
    this.dbManager = createProjectDatabase(this.workspacePath);
    await this.dbManager.initialize();
    return this.dbManager;
  }

  async cleanup(): Promise<void> {
    if (this.dbManager) {
      this.dbManager.close();
      this.dbManager = null;
    }
    
    // Try to delete test database
    try {
      const dbPath = path.join(this.workspacePath, '.opencode', 'database.db');
      await fs.unlink(dbPath);
      // Also try to remove .opencode directory if empty
      try {
        await fs.rmdir(path.join(this.workspacePath, '.opencode'));
      } catch {
        // Ignore if not empty or doesn't exist
      }
    } catch (error) {
      // Ignore if file doesn't exist
    }
  }

  getWorkspacePath(): string {
    return this.workspacePath;
  }

  getDbManager(): DatabaseManager | null {
    return this.dbManager;
  }
}

/**
 * Create a test workspace directory
 */
export async function createTestWorkspace(testName: string): Promise<string> {
  const testDir = path.join(process.cwd(), '.test-workspaces', testName);
  await fs.mkdir(testDir, { recursive: true });
  return testDir;
}

/**
 * Cleanup test workspace
 */
export async function cleanupTestWorkspace(workspacePath: string): Promise<void> {
  try {
    await fs.rm(workspacePath, { recursive: true, force: true });
  } catch (error) {
    // Ignore cleanup errors
  }
}
