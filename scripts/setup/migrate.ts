#!/usr/bin/env tsx
/**
 * Migration Script
 * Run database migrations for all projects or a specific project
 */

import { createProjectDatabase } from '../../src/database/db';
import { promises as fs } from 'fs';
import path from 'path';

async function runMigrationsForProject(workspacePath: string): Promise<void> {
  console.log(`\n📦 Running migrations for: ${workspacePath}`);
  
  const dbManager = createProjectDatabase(workspacePath);
  await dbManager.initialize();

  try {
    const migrationsPath = path.join(process.cwd(), 'src', 'database', 'migrations');
    await dbManager.runMigrations(migrationsPath);
    console.log(`✅ Migrations completed for: ${workspacePath}\n`);
  } catch (error: any) {
    console.error(`❌ Migration failed for ${workspacePath}: ${error.message}`);
    throw error;
  } finally {
    dbManager.close();
  }
}

async function main() {
  const workspacePath = process.argv[2];

  if (workspacePath) {
    // Run migrations for specific project
    await runMigrationsForProject(workspacePath);
  } else {
    // Run migrations for all projects in .opencode directory
    console.log('🔍 Searching for projects...');
    
    const opencodeDir = path.join(process.cwd(), '.opencode');
    try {
      const entries = await fs.readdir(opencodeDir, { withFileTypes: true });
      
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const projectPath = path.join(opencodeDir, entry.name);
          const dbPath = path.join(projectPath, 'database.db');
          
          try {
            await fs.access(dbPath);
            await runMigrationsForProject(projectPath);
          } catch {
            // Skip if no database file
            console.log(`⏭️  Skipping ${entry.name} (no database found)`);
          }
        }
      }
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        console.log('ℹ️  No .opencode directory found. Migrations will run automatically when projects are initialized.');
      } else {
        console.error(`❌ Error: ${error.message}`);
        process.exit(1);
      }
    }
  }

  console.log('✅ All migrations completed!');
}

main().catch((error) => {
  console.error('❌ Migration script failed:', error);
  process.exit(1);
});
