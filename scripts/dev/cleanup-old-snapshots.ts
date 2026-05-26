#!/usr/bin/env tsx
/**
 * Cleanup Old Snapshots
 * Removes old workspace snapshots and agent workspaces to free up space
 * Uses git worktree remove for proper cleanup of worktrees
 */

import { promises as fs } from 'fs';
import type { Dirent } from 'fs';
import path from 'path';
import { config } from '../../src/config';
import { removeWorktree, worktreeExists } from '../../src/utils/git-worktree';

type SnapshotEntry = {
  name: string;
  fullPath: string;
  mtimeMs: number;
};

const retentionDays = Number.parseInt(process.env.SNAPSHOT_RETENTION_DAYS || '7', 10);
const keepLatest = Number.parseInt(process.env.SNAPSHOT_KEEP_LATEST || '3', 10);
const cleanAgentWorkspaces = process.env.SNAPSHOT_CLEAN_AGENT_WORKSPACES !== 'false';

const retentionMs = Math.max(0, retentionDays) * 24 * 60 * 60 * 1000;
const cutoffTime = Date.now() - retentionMs;

async function getDirSize(dirPath: string): Promise<number> {
  let total = 0;
  const stack: string[] = [dirPath];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    let entries: Dirent[];
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }
      try {
        const stat = await fs.stat(fullPath);
        total += stat.size;
      } catch {
        // Ignore files that disappear during traversal
      }
    }
  }

  return total;
}

function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  for (const unit of units) {
    if (value < 1024) return `${value.toFixed(1)}${unit}`;
    value /= 1024;
  }
  return `${value.toFixed(1)}PB`;
}

async function listSnapshotDirs(baseDir: string): Promise<SnapshotEntry[]> {
  let entries: Dirent[];
  try {
    entries = await fs.readdir(baseDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const dirs = entries.filter(entry => entry.isDirectory()).map(entry => entry.name);
  const results: SnapshotEntry[] = [];

  for (const name of dirs) {
    const fullPath = path.join(baseDir, name);
    try {
      const stat = await fs.stat(fullPath);
      results.push({ name, fullPath, mtimeMs: stat.mtimeMs });
    } catch {
      // Skip entries that disappear
    }
  }

  return results;
}

function selectEntriesToDelete(entries: SnapshotEntry[]): SnapshotEntry[] {
  if (entries.length === 0) return [];
  const sorted = [...entries].sort((a, b) => b.mtimeMs - a.mtimeMs);
  const keepCount = Math.max(0, keepLatest);
  const keepSet = new Set(sorted.slice(0, keepCount).map(entry => entry.fullPath));

  return sorted.filter(entry => {
    if (keepSet.has(entry.fullPath)) return false;
    if (retentionMs === 0) return false;
    return entry.mtimeMs < cutoffTime;
  });
}

async function cleanupEntries(entries: SnapshotEntry[]): Promise<number> {
  let freed = 0;
  for (const entry of entries) {
    try {
      const size = await getDirSize(entry.fullPath);
      
      // Check if this is a worktree and remove it properly
      if (await worktreeExists(entry.fullPath)) {
        console.log(`🗑️  Removing worktree ${entry.name}...`);
        await removeWorktree(config.workspacePath, entry.fullPath);
        console.log(`✅ Removed worktree ${entry.name} (${formatBytes(size)})`);
      } else {
        // Not a worktree, use regular deletion
        await fs.rm(entry.fullPath, { recursive: true, force: true });
        console.log(`🗑️  Deleted ${entry.name} (${formatBytes(size)})`);
      }
      
      freed += size;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`⚠️  Failed to delete ${entry.name}: ${message}`);
    }
  }
  return freed;
}

async function cleanupOldSnapshots(): Promise<void> {
  console.log('🧹 Cleaning up old snapshots\n');
  console.log(`Snapshots dir: ${config.snapshotsDir}`);
  console.log(`Retention: ${retentionDays} day(s), keep latest: ${keepLatest}`);
  console.log(`Clean agent workspaces: ${cleanAgentWorkspaces}\n`);

  try {
    await fs.access(config.snapshotsDir);
  } catch {
    console.log('✅ Snapshots directory does not exist; nothing to clean.');
    return;
  }

  const baseEntries = (await listSnapshotDirs(config.snapshotsDir))
    .filter(entry => entry.name !== 'agent-workspaces');
  const baseToDelete = selectEntriesToDelete(baseEntries);

  if (baseToDelete.length === 0) {
    console.log('✅ No old workspace snapshots to delete.');
  } else {
    console.log(`🧾 Deleting ${baseToDelete.length} old workspace snapshot(s)...`);
  }

  let freed = await cleanupEntries(baseToDelete);

  if (cleanAgentWorkspaces) {
    const agentDir = path.join(config.snapshotsDir, 'agent-workspaces');
    const agentEntries = await listSnapshotDirs(agentDir);
    const agentToDelete = selectEntriesToDelete(agentEntries);

    if (agentToDelete.length === 0) {
      console.log('✅ No old agent workspaces to delete.');
    } else {
      console.log(`🧾 Deleting ${agentToDelete.length} old agent workspace(s)...`);
      freed += await cleanupEntries(agentToDelete);
    }
  }

  console.log(`\n✅ Cleanup complete. Freed ${formatBytes(freed)}.`);
}

cleanupOldSnapshots().catch(error => {
  console.error('❌ Cleanup failed:', error);
  process.exit(1);
});
