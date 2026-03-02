/**
 * Workspace Path Mapping Utility
 * Maps workspace paths between host and Docker container environments
 */

import * as path from 'path';
import { existsSync, accessSync, constants } from 'fs';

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

  // If the path is already an explicit workspace directory path, preserve it.
  // This prevents accidentally collapsing "/workspaces/<repo>" into a global
  // WORKSPACE_PATH value (e.g. "/workspace" or "/workspaces").
  const configuredWorkspacesDir = process.env.WORKSPACES_DIR?.replace(/\/+$/, '');
  const isExplicitWorkspacePath =
    workspacePath.startsWith('/workspaces/') ||
    (!!configuredWorkspacesDir && workspacePath.startsWith(`${configuredWorkspacesDir}/`));
  if (isExplicitWorkspacePath) {
    return workspacePath;
  }

  // Fallback override: explicit workspace path from environment.
  if (process.env.WORKSPACE_PATH) {
    return process.env.WORKSPACE_PATH;
  }

  // Only apply host->container mappings when actually running in a container
  if (!isDockerEnvironment()) {
    return workspacePath;
  }

  // Legacy mapping used across older tests/data:
  // any "numrh-platform" path in Docker should resolve to /workspace.
  if (
    workspacePath === '/home/github/numrh-platform' ||
    workspacePath.includes('numrh-platform') ||
    workspacePath.startsWith('workspaces/numrh-platform')
  ) {
    return '/workspace';
  }
  
  // Default Docker mapping for common workspace paths
  // Map host workspace paths to /workspaces in Docker container (Docker volume)
  // Backward compatibility: keep old path mappings so stored paths (e.g. snapshotWorkspacePath
  // in sessions.json) from previous deployments still resolve correctly.
  const workspaceMappings: Array<[string | RegExp, string]> = [
    // Old path (for backward compatibility)
    ['/home/github/numrh-platform', '/workspaces/numrh-development-platform'],
    // Correct path: workspaces/numrh-development-platform
    [/\/home\/github\/numrh-development-platform/, '/workspaces/numrh-development-platform'],
    [/\/app\/workspaces\/numrh-development-platform/, '/workspaces/numrh-development-platform'],
    // If path contains 'numrh-development-platform', map to /workspaces
    [/numrh-development-platform/, '/workspaces/numrh-development-platform'],
  ];
  
  // Check if path matches any mapping pattern
  for (const [pattern, mappedPath] of workspaceMappings) {
    if (typeof pattern === 'string') {
      if (workspacePath === pattern || workspacePath.includes(pattern)) {
        return mappedPath;
      }
    } else {
      // RegExp pattern
      if (pattern.test(workspacePath)) {
        return mappedPath;
      }
    }
  }
  
  // If WORKSPACES_DIR is set and path doesn't match any pattern,
  // construct path using WORKSPACES_DIR
  if (process.env.WORKSPACES_DIR) {
    const repoName = extractRepoName(workspacePath);
    if (repoName) {
      return `${process.env.WORKSPACES_DIR}/${repoName}`;
    }
  }
  
  // Return original path if no mapping needed
  return workspacePath;
}

/**
 * Extract repository name from workspace path
 * Helper function for path construction
 */
function extractRepoName(workspacePath: string): string | null {
  // Try to extract repo name from common path patterns
  const patterns = [
    /([^/]+)\/?$/,  // Last segment
    /([^/]+)\/workspaces\/([^/]+)/,  // workspaces/repo-name
    /([^/]+)-development-platform/,  // repo-development-platform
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
