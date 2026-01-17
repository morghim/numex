/**
 * Workspace Path Mapping Utility
 * Maps workspace paths between host and Docker container environments
 */

import { existsSync, accessSync, constants } from 'fs';

/**
 * Map workspace path for Docker container
 * Converts host paths to container paths when running in Docker
 * 
 * @param workspacePath - Original workspace path (from host)
 * @returns Mapped workspace path (for container or host)
 */
export function mapWorkspacePath(workspacePath: string): string {
  // If WORKSPACE_PATH environment variable is set, use it
  // This is the primary way to configure the workspace path in Docker
  if (process.env.WORKSPACE_PATH) {
    return process.env.WORKSPACE_PATH;
  }

  // Only apply host->container mappings when actually running in a container.
  // Otherwise we risk mapping to /workspace on the host and failing permissions.
  if (!isDockerEnvironment()) {
    return workspacePath;
  }
  
  // Default Docker mapping for common workspace paths
  // Map host workspace paths to /workspace in Docker container
  const workspaceMappings: Array<[string | RegExp, string]> = [
    // Old path (for backward compatibility)
    ['/home/github/numrh-platform', '/workspace'],
    // Correct path: workspaces/numrh-platform
    [/\/home\/github\/opencode-github-bridge\/workspaces\/numrh-platform/, '/workspace'],
    [/workspaces\/numrh-platform/, '/workspace'],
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
  
  // Return original path if no mapping needed
  return workspacePath;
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
