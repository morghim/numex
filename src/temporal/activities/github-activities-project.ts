/**
 * GitHub Activities: Project items
 */

import { githubCLI, GitHubProjectItem } from '../../services/github-cli.service.js';

/**
 * Fetch project items from GitHub
 */
export async function fetchProjectItems(
  projectId: string
): Promise<GitHubProjectItem[]> {
  try {
    return await githubCLI.listProjectItems(projectId);
  } catch (error: unknown) {
    throw new Error(`Failed to fetch project items: ${(error as Error).message}`);
  }
}

/**
 * Update project item field
 */
export async function updateProjectItemField(
  projectId: string,
  itemId: string,
  fieldId: string,
  optionId: string
): Promise<void> {
  try {
    await githubCLI.updateItemField(projectId, itemId, fieldId, optionId);
  } catch (error: unknown) {
    throw new Error(`Failed to update project item: ${(error as Error).message}`);
  }
}
