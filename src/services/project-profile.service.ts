/**
 * Project Profile Service
 * Lightweight workspace analysis: tech stack, package manager, test command, conventions.
 * Result is cached per workspace path to avoid repeated I/O.
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import { logger } from '../utils/logger.js';

export interface ProjectProfile {
  workspacePath: string;
  techStack: string[];
  packageManager: 'npm' | 'yarn' | 'pnpm' | 'pip' | 'go' | 'unknown';
  testCommand: string;
  conventions: string;
  /** One-line summary for prompts */
  oneLiner: string;
}

const cache = new Map<string, { profile: ProjectProfile; mtime: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function getCacheKey(workspacePath: string): string {
  return workspacePath;
}

async function detectPackageManager(workspacePath: string): Promise<ProjectProfile['packageManager']> {
  try {
    if (await fs.stat(join(workspacePath, 'package.json')).then(() => true).catch(() => false)) {
      if (await fs.stat(join(workspacePath, 'yarn.lock')).then(() => true).catch(() => false)) return 'yarn';
      if (await fs.stat(join(workspacePath, 'pnpm-lock.yaml')).then(() => true).catch(() => false)) return 'pnpm';
      return 'npm';
    }
    if (await fs.stat(join(workspacePath, 'requirements.txt')).then(() => true).catch(() => false)) return 'pip';
    if (await fs.stat(join(workspacePath, 'go.mod')).then(() => true).catch(() => false)) return 'go';
  } catch {
    // ignore
  }
  return 'unknown';
}

async function inferTestCommand(workspacePath: string, pkgManager: ProjectProfile['packageManager']): Promise<string> {
  try {
    const pkgPath = join(workspacePath, 'package.json');
    const raw = await fs.readFile(pkgPath, 'utf-8');
    const pkg = JSON.parse(raw) as { scripts?: Record<string, string> };
    const scripts = pkg.scripts ?? {};
    if (scripts.test) return `${pkgManager === 'yarn' ? 'yarn' : pkgManager === 'pnpm' ? 'pnpm' : 'npm'} test`;
    if (scripts.build) return `${pkgManager === 'yarn' ? 'yarn' : pkgManager === 'pnpm' ? 'pnpm' : 'npm'} run build`;
  } catch {
    // ignore
  }
  if (pkgManager === 'npm' || pkgManager === 'yarn' || pkgManager === 'pnpm') return 'npm test';
  if (pkgManager === 'pip') return 'pytest';
  if (pkgManager === 'go') return 'go test ./...';
  return 'run tests';
}

async function inferTechStack(workspacePath: string): Promise<string[]> {
  const stack: string[] = [];
  try {
    const pkgPath = join(workspacePath, 'package.json');
    if (await fs.stat(pkgPath).then(() => true).catch(() => false)) {
      const raw = await fs.readFile(pkgPath, 'utf-8');
      const pkg = JSON.parse(raw) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps.typescript) stack.push('TypeScript');
      else if (Object.keys(deps).length > 0) stack.push('JavaScript');
      if (deps.react) stack.push('React');
      if (deps.vitest || deps.jest) stack.push('Vitest/Jest');
    }
    if (await fs.stat(join(workspacePath, 'requirements.txt')).then(() => true).catch(() => false)) stack.push('Python');
    if (await fs.stat(join(workspacePath, 'go.mod')).then(() => true).catch(() => false)) stack.push('Go');
  } catch {
    // ignore
  }
  return stack.length > 0 ? stack : ['unknown'];
}

/**
 * Get or compute project profile for a workspace. Uses in-memory cache with TTL.
 */
export async function getProjectProfile(workspacePath: string): Promise<ProjectProfile> {
  const key = getCacheKey(workspacePath);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.mtime < CACHE_TTL_MS) {
    return cached.profile;
  }

  const packageManager = await detectPackageManager(workspacePath);
  const testCommand = await inferTestCommand(workspacePath, packageManager);
  const techStack = await inferTechStack(workspacePath);
  const conventions = 'Use small, reviewable commits; prefer type-safe changes; keep edits scoped.';
  const oneLiner = [
    `Project: ${techStack.join(', ') || 'unknown'}`,
    packageManager !== 'unknown' ? `Package manager: ${packageManager}` : '',
    `Test: ${testCommand}. ${conventions}`,
  ]
    .filter(Boolean)
    .join('. ');

  const profile: ProjectProfile = {
    workspacePath,
    techStack,
    packageManager,
    testCommand,
    conventions,
    oneLiner,
  };
  cache.set(key, { profile, mtime: Date.now() });
  logger.info(`📁 Project profile built for ${workspacePath}: ${profile.oneLiner.slice(0, 80)}…`);
  return profile;
}

/**
 * Clear cache (e.g. for tests).
 */
export function clearProjectProfileCache(): void {
  cache.clear();
}
