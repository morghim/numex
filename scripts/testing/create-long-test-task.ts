#!/usr/bin/env tsx
/**
 * Create a LONG test task to test PR creation
 */

import { taskService } from '../../src/services/task.service';
import { projectService } from '../../src/services/project.service';
import { createProjectDatabase } from '../../src/database/db';
import { ProjectRepository } from '../../src/database/repositories/project.repository';
import path from 'path';

async function createLongTestTask() {
  const workspacePath = path.resolve('./workspaces/numrh-platform');
  
  console.log('🚀 Creating LONG test task for PR creation test\n');
  console.log(`Workspace: ${workspacePath}\n`);

  // Initialize database
  const dbManager = createProjectDatabase(workspacePath);
  await dbManager.initialize();

  try {
    // Get or create project
    const projectRepo = new ProjectRepository(dbManager);
    let project = projectRepo.getAll().find(p => {
      const storedPath = path.resolve(p.workspacePath);
      return storedPath === workspacePath;
    });

    if (!project) {
      console.log('📋 Creating project...');
      const projectId = `project-${Date.now()}`;
      project = projectRepo.create({
        id: projectId,
        name: 'Numrh Platform',
        githubRepo: 'test/test-repo',
        workspacePath: workspacePath,
        databasePath: path.join(workspacePath, '.opencode', 'database.db'),
        snapshotsDir: path.join(workspacePath, '.opencode', 'snapshots'),
        sessionsFile: path.join(workspacePath, '.opencode', 'sessions.json'),
      });
      console.log(`✅ Project created: ${project.id}\n`);
    } else {
      console.log(`✅ Using existing project: ${project.id}\n`);
    }

    // Create LONG task (multiple files, long description)
    const longDescription = `Implement a comprehensive user authentication system for the platform. This task requires changes across multiple layers:

1. Backend Service Layer:
   - Create authentication service (src/services/auth.service.ts)
   - Implement JWT token generation and validation
   - Add password hashing with bcrypt
   - Create session management

2. API Routes:
   - Add login endpoint (src/routes/auth/login.ts)
   - Add register endpoint (src/routes/auth/register.ts)
   - Add logout endpoint (src/routes/auth/logout.ts)
   - Add token refresh endpoint (src/routes/auth/refresh.ts)

3. Database Schema:
   - Create users table migration (migrations/001_create_users.sql)
   - Create sessions table migration (migrations/002_create_sessions.sql)
   - Add indexes for performance

4. Frontend Components:
   - Create Login component (src/components/auth/Login.tsx)
   - Create Register component (src/components/auth/Register.tsx)
   - Create Auth context provider (src/contexts/AuthContext.tsx)
   - Add protected route wrapper (src/components/auth/ProtectedRoute.tsx)

5. Middleware:
   - Create authentication middleware (src/middleware/auth.middleware.ts)
   - Add request validation
   - Add error handling

This is a complex feature that touches multiple files and requires careful coordination between frontend and backend.`;

    console.log('📝 Creating LONG test task...\n');

    const task = await taskService.createTask(workspacePath, {
      projectId: project.id,
      title: 'LONG Test Task: Implement User Authentication System',
      description: longDescription,
      state: 'BACKLOG',
      priority: 'high',
      filesToModify: [
        'src/services/auth.service.ts',
        'src/routes/auth/login.ts',
        'src/routes/auth/register.ts',
        'src/routes/auth/logout.ts',
        'src/routes/auth/refresh.ts',
        'migrations/001_create_users.sql',
        'migrations/002_create_sessions.sql',
        'src/components/auth/Login.tsx',
        'src/components/auth/Register.tsx',
        'src/contexts/AuthContext.tsx',
        'src/components/auth/ProtectedRoute.tsx',
        'src/middleware/auth.middleware.ts',
      ],
      filesToRead: [
        'src/config/database.ts',
        'src/types/user.ts',
      ],
    });

    console.log(`✅ LONG test task created!\n`);
    console.log(`   ID: ${task.id}`);
    console.log(`   Title: ${task.title}`);
    console.log(`   State: ${task.state}`);
    console.log(`   Files to Modify: ${task.filesToModify?.length || 0}`);
    console.log(`   Description Length: ${task.description?.length || 0} characters\n`);

    console.log('📋 Next steps:\n');
    console.log('1. Start the task:');
    console.log(`   npx tsx src/cli/index.ts task start ${task.id} --workspace ./workspaces/numrh-platform\n`);
    
    console.log('2. Watch logs (in another terminal):');
    console.log(`   docker compose logs -f temporal-worker\n`);
    
    console.log('3. Analyze task progress:');
    console.log(`   npx tsx src/cli/index.ts task analyze ${task.id} --workspace ./workspaces/numrh-platform\n`);

    console.log('📊 Task Classification:');
    const filesToTouch = (task.filesToModify?.length || 0) + (task.filesToRead?.length || 0);
    const hasDeps = (task.dependencies?.length || 0) + (task.blockers?.length || 0) > 0;
    const descLength = task.description?.length || 0;
    const isShort = filesToTouch <= 1 && !hasDeps && descLength < 500;
    
    console.log(`   Files to touch: ${filesToTouch} ${filesToTouch > 1 ? '✅ (LONG)' : '❌ (SHORT)'}`);
    console.log(`   Has dependencies: ${hasDeps} ${hasDeps ? '✅ (LONG)' : ''}`);
    console.log(`   Description length: ${descLength} ${descLength >= 500 ? '✅ (LONG)' : '❌ (SHORT)'}`);
    console.log(`   Is SHORT task: ${isShort} ${isShort ? '❌' : '✅ (WILL CREATE PR if has GitHub issue)'}\n`);

  } finally {
    dbManager.close();
  }
}

createLongTestTask().catch((error) => {
  console.error('❌ Failed:', error);
  if (error.stack) {
    console.error(error.stack);
  }
  process.exit(1);
});
