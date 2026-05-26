#!/usr/bin/env tsx
/**
 * Create Minimal Project
 * Creates a minimal project entry for sync to work
 */

import { createProjectDatabase } from '../../src/database/db.js';
import { ProjectRepository } from '../../src/database/repositories/project.repository.js';
import path from 'path';

const workspacePath = '/workspaces/numrh-development-platform';
const db = createProjectDatabase(workspacePath);
await db.initialize();

const repo = new ProjectRepository(db);
const projectId = `project-${Date.now()}`;
const project = repo.create({
  id: projectId,
  name: 'numrh-ai-development-platform',
  githubRepo: 'morghim/numrh-development-platform',
  githubProjectId: 'PVT_kwHOBGK2Jc4BNZNC',
  workspacePath: workspacePath,
  databasePath: path.join(workspacePath, '.opencode', 'database.db'),
  snapshotsDir: path.join(workspacePath, '.opencode', 'snapshots'),
  sessionsFile: path.join(workspacePath, '.opencode', 'sessions.json'),
  analysis: JSON.stringify({}),
  config: JSON.stringify({}),
});

console.log('✅ Project created:', project.id);
console.log('   Name:', project.name);
console.log('   GitHub Project ID:', project.githubProjectId);
db.close();
