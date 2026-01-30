#!/usr/bin/env tsx
/**
 * Quick manual check with a real repo: exercises createWorktreeOnRemoteBranch
 * and removeWorktree using the current repository and current branch.
 * Run from repo root after full test suite.
 */

import { execSync } from 'child_process';
import path from 'path';
import {
  createWorktreeOnRemoteBranch,
  removeWorktree,
} from '../src/utils/git-worktree.js';

async function main() {
  const repoRoot = process.cwd();
  // Resolve repo root via git (in case cwd is a subdir)
  let baseRepoPath: string;
  try {
    baseRepoPath = execSync('git rev-parse --show-toplevel', {
      encoding: 'utf-8',
      cwd: repoRoot,
    }).trim();
  } catch {
    console.error('❌ Not in a git repository');
    process.exit(1);
  }

  // Prefer upstream branch (e.g. origin/main); fallback to current branch with origin/
  let remoteBranch: string;
  try {
    const upstream = execSync('git rev-parse --abbrev-ref @{u} 2>/dev/null', {
      encoding: 'utf-8',
      cwd: baseRepoPath,
    }).trim();
    if (upstream && upstream.includes('/')) {
      remoteBranch = upstream;
    } else {
      const branch = execSync('git rev-parse --abbrev-ref HEAD', {
        encoding: 'utf-8',
        cwd: baseRepoPath,
      }).trim();
      remoteBranch = `origin/${branch}`;
    }
  } catch {
    // No upstream: use origin/main for manual check (branch that usually exists)
    remoteBranch = 'origin/main';
  }

  const worktreePath = path.join(
    baseRepoPath,
    '.worktrees',
    `manual-check-${Date.now()}`
  );

  console.log('🧪 Quick manual check with real repo');
  console.log('   Repo:', baseRepoPath);
  console.log('   Remote branch:', remoteBranch);
  console.log('   Worktree path:', worktreePath);

  try {
    await createWorktreeOnRemoteBranch(baseRepoPath, worktreePath, remoteBranch);
    console.log('✅ createWorktreeOnRemoteBranch succeeded');
  } catch (err) {
    console.error('❌ createWorktreeOnRemoteBranch failed:', err);
    process.exit(1);
  }

  try {
    await removeWorktree(baseRepoPath, worktreePath);
    console.log('✅ removeWorktree (cleanup) succeeded');
  } catch (err) {
    console.warn('⚠️  removeWorktree failed (clean up manually):', err);
    process.exit(1);
  }

  console.log('✅ Manual check passed');
}

main();
