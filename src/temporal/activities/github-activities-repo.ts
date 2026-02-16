/**
 * GitHub Activities: Repo and project lookup
 */

import { logger } from '../../utils/logger.js';
import { projectService } from '../../services/project.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Get GitHub repo for a workspace (used by workflows via activity)
 */
export async function getProjectRepoActivity(workspacePath: string): Promise<string | null> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const project = await projectService.getProjectByWorkspace(actualWorkspacePath);
    return project?.project.githubRepo || null;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to get project repo: ${errorMessage}`);
  }
}

/**
 * Get project by workspace path (returns full project with projectId)
 */
export async function getProjectByWorkspaceActivity(workspacePath: string): Promise<{ id: string; name: string; githubRepo: string } | null> {
  logger.info(`🔍 [Activity] Getting project by workspace`);
  logger.info(`   Workspace: ${workspacePath}`);
  logger.info(`   Status: GETTING_PROJECT`);

  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    logger.info(`   Mapped workspace: ${actualWorkspacePath}`);

    const project = await projectService.getProjectByWorkspace(actualWorkspacePath);

    if (project) {
      logger.info(`✅ [Activity] Project found`);
      logger.info(`   Project ID: ${project.project.id}`);
      logger.info(`   Project name: ${project.project.name}`);
      logger.info(`   GitHub repo: ${project.project.githubRepo}`);
      logger.info(`   Workspace path: ${project.project.workspacePath}`);
      logger.info(`   Status: PROJECT_FOUND`);
      return {
        id: project.project.id,
        name: project.project.name,
        githubRepo: project.project.githubRepo,
      };
    } else {
      logger.info(`❌ [Activity] Project not found`);
      logger.info(`   Workspace: ${actualWorkspacePath}`);
      logger.info(`   Status: PROJECT_NOT_FOUND`);
      return null;
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`❌ [Activity] Failed to get project`);
    logger.error(`   Workspace: ${workspacePath}`);
    logger.error(`   Error: ${errorMessage}`);
    logger.error(`   Status: GET_PROJECT_FAILED`);
    throw new Error(`Failed to get project by workspace: ${errorMessage}`);
  }
}
