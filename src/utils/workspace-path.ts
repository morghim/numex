/**
 * Workspace Path Mapping Utility
 * Maps workspace paths between host and Docker container environments
 */

import * as path from 'path';
import { existsSync, accessSync, constants } from 'fs';

function normalizeDir(input: string | undefined): string | undefined {
  if (!input) return undefined;
  return path.normalize(input.replace(/\/+$/, ''));
}

/**
 * Resolve workspace path to a canonical absolute form.
 * Use before DB path construction and project lookup so relative vs absolute
 * and different path forms match consistently.
 */
export function resolveWorkspacePath(workspacePath: string): string {
  if (!workspacePath || typeof workspacePath !== 'string') {
    throw new Error('Invalid workspace path');
  }
  return path.normalize(path.resolve(workspacePath));
}

/**
 * Map workspace path for Docker container
 * Converts host paths to container paths when running in Docker
 * 
 * Best Practice: Always prioritize the actual workspace path passed as parameter
 * over environment variables to ensure correct path resolution.
 * 
 * @param workspacePath - Original workspace path (from host or container)
 * @returns Mapped workspace path (for container or host)
 */
export function mapWorkspacePath(workspacePath: string): string {
  // Validate input (empty string is treated as a pass-through for compatibility).
  if (typeof workspacePath !== 'string') {
    throw new Error('Invalid workspace path: must be a non-empty string');
  }
  if (workspacePath === '') {
    return '';
  }

  const normalizedInput = path.normalize(workspacePath);
  const configuredWorkspacePath = normalizeDir(process.env.WORKSPACE_PATH);
  const configuredWorkspacesDir = normalizeDir(process.env.WORKSPACES_DIR || '/workspaces');
  const localWorkspacesDir = normalizeDir(path.join(process.cwd(), 'workspaces'));

  // If the path is already an explicit workspace directory path, preserve it.
  // This prevents accidentally collapsing "/workspaces/<repo>" into a global
  // WORKSPACE_PATH value (e.g. "/workspace" or "/workspaces").
  const isExplicitWorkspacePath =
    normalizedInput.startsWith('/workspaces/') ||
    (!!configuredWorkspacesDir && normalizedInput.startsWith(`${configuredWorkspacesDir}${path.sep}`));
  if (isExplicitWorkspacePath) {
    return normalizedInput;
  }

  // Only apply host->container mappings when actually running in a container
  if (!isDockerEnvironment()) {
    return normalizedInput;
  }

  // Explicit single-workspace override wins for non-workspaces paths.
  if (configuredWorkspacePath) {
    return configuredWorkspacePath;
  }

  // Generic host->container mapping for workspace collections.
  const repoName = extractRepoName(normalizedInput);
  if (repoName && configuredWorkspacesDir) {
    if (!!localWorkspacesDir && normalizedInput.startsWith(`${localWorkspacesDir}${path.sep}`)) {
      return path.join(configuredWorkspacesDir, repoName);
    }

    const workspacesSegment = `${path.sep}workspaces${path.sep}${repoName}`;
    if (normalizedInput.includes(workspacesSegment)) {
      return path.join(configuredWorkspacesDir, repoName);
    }
  }

  // Return original path if no mapping needed
  return normalizedInput;
}

/**
 * Extract repository name from workspace path
 * Helper function for path construction
 */
function extractRepoName(workspacePath: string): string | null {
  const normalized = path.normalize(workspacePath);
  const workspacesMatch = normalized.match(/(?:^|[\\/])workspaces[\\/]+([^\\/]+)/);
  if (workspacesMatch?.[1]) {
    return workspacesMatch[1];
  }

  const patterns = [
    /([^\\/]+)[\\/]?$/, // Last segment
  ];
  
  for (const pattern of patterns) {
    const match = workspacePath.match(pattern);
    if (match) {
      return match[match.length - 1];
    }
  }
  
  return null;
}

/**
 * Check if we're running in Docker container
 */
export function isDockerEnvironment(): boolean {
  if (process.env.WORKSPACE_PATH) return true;
  if (process.env.DOCKER_CONTAINER === 'true' || process.env.CONTAINER === 'true') return true;
  // Standard marker file inside Docker
  if (existsSync('/.dockerenv')) return true;
  // If /workspace exists and is writable, we likely run in the container image layout.
  try {
    accessSync('/workspace', constants.W_OK);
    return true;
  } catch {
    return false;
  }
}
