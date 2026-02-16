/**
 * GitHub Activities: Sync from GitHub
 */

import { syncService } from '../../services/sync.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Sync from GitHub Projects
 */
export async function syncFromGitHubActivity(
  workspacePath: string
): Promise<unknown> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await syncService.syncFromGitHub(actualWorkspacePath);
  } catch (error: unknown) {
    throw new Error(`Failed to sync from GitHub: ${(error as Error).message}`);
  }
}

/**
 * Get sync state
 */
export async function getSyncStateActivity(
  workspacePath: string
): Promise<unknown> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await syncService.getSyncState(actualWorkspacePath);
  } catch (error: unknown) {
    throw new Error(`Failed to get sync state: ${(error as Error).message}`);
  }
}
