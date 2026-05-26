#!/usr/bin/env tsx
/**
 * Cleanup Old Agent Workspaces
 * Removes old workspace snapshots to free up space
 */

import { agentWorkspaceService } from '../../src/services/agent-workspace.service';
import { projectService } from '../../src/services/project.service';
import { promises as fs } from 'fs';
import path from 'path';

const workspacePath = '/home/github/numrh-platform';

async function cleanupOldWorkspaces() {
  console.log('🧹 Cleaning up old agent workspaces\n');
  console.log('=' .repeat(60) + '\n');

  const snapshotsDir = path.join(workspacePath, '.opencode', 'snapshots');
  
  try {
    const workspaces = await agentWorkspaceService.listAgentWorkspaces(workspacePath);
    console.log(`📋 Found ${workspaces.length} agent workspace(s)\n`);

    if (workspaces.length === 0) {
      console.log('✅ No workspaces to clean up');
      return;
    }

    // Get workspace info and sort by creation time (oldest first)
    const workspaceInfo = await Promise.all(
      workspaces.map(async (wsPath) => {
        const info = await agentWorkspaceService.getWorkspaceInfo(wsPath);
        const stats = await fs.stat(wsPath);
        return {
          path: wsPath,
          size: info.size,
          createdAt: stats.birthtime,
        };
      })
    );

    // Sort by creation time (oldest first)
    workspaceInfo.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    console.log('📊 Workspace sizes:');
    workspaceInfo.forEach((info, index) => {
      const name = path.basename(info.path);
      const sizeMB = (info.size / 1024 / 1024).toFixed(2);
      console.log(`   ${index + 1}. ${name.substring(0, 50)}...`);
      console.log(`      Size: ${sizeMB} MB, Created: ${info.createdAt.toISOString().split('T')[0]}`);
    });

    // Keep only the 3 most recent, delete the rest
    const toKeep = 3;
    const toDelete = workspaceInfo.slice(0, Math.max(0, workspaceInfo.length - toKeep));

    if (toDelete.length === 0) {
      console.log(`\n✅ All workspaces are recent (keeping last ${toKeep})`);
      return;
    }

    console.log(`\n🗑️  Deleting ${toDelete.length} old workspace(s)...\n`);

    let freedSpace = 0;
    for (const ws of toDelete) {
      try {
        console.log(`   Deleting: ${path.basename(ws.path)}...`);
        await agentWorkspaceService.cleanupAgentWorkspace(ws.path);
        freedSpace += ws.size;
        console.log(`   ✅ Deleted (freed ${(ws.size / 1024 / 1024).toFixed(2)} MB)`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.log(`   ⚠️  Failed: ${errorMessage}`);
      }
    }

    console.log(`\n✅ Cleanup completed!`);
    console.log(`   Freed: ${(freedSpace / 1024 / 1024).toFixed(2)} MB`);
    console.log(`   Kept: ${workspaceInfo.length - toDelete.length} workspace(s)`);

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`❌ Cleanup failed: ${errorMessage}`);
  }
}

cleanupOldWorkspaces().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
