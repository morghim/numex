#!/usr/bin/env tsx
/**
 * Run Database Migrations
 * Ensures database schema is up to date
 */

import { createProjectDatabase } from '../../src/database/db';
import path from 'path';

const workspacePath = process.argv[2] || '/home/github/numrh-platform';

async function runMigrations() {
  console.log('🔄 Running database migrations...\n');
  console.log(`Workspace: ${workspacePath}\n`);

  try {
    const dbManager = createProjectDatabase(workspacePath);
    await dbManager.initialize();

    const migrationsPath = path.join(process.cwd(), 'src', 'database', 'migrations');
    await dbManager.runMigrations(migrationsPath);

    console.log('\n✅ Migrations completed successfully!');
    dbManager.close();
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ Migration failed: ${errorMessage}`);
    process.exit(1);
  }
}

runMigrations().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
