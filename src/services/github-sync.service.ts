/**
 * GitHub Sync Service
 * Handles syncing task state changes to GitHub Projects
 */

import { projectService } from './project.service.js';
import { logger } from '../utils/logger.js';
import { taskService } from './task.service.js';
import { githubCLI } from './github-cli.service.js';

export interface StateMapping {
  localState: string;
  githubStatus: string;
}

export class GitHubSyncService {
  private getProjectOwner(project: { githubProjectOwner?: string | null; githubRepo?: string | null }): string | null {
    if (project.githubProjectOwner && project.githubProjectOwner.trim()) {
      return project.githubProjectOwner.trim();
    }
    if (project.githubRepo && project.githubRepo.includes('/')) {
      return project.githubRepo.split('/')[0]?.trim() || null;
    }
    return null;
  }

  /**
   * Map local task state to GitHub project status
   */
  private getStateMapping(): StateMapping[] {
    return [
      { localState: 'BACKLOG', githubStatus: 'Backlog' },
      { localState: 'READY', githubStatus: 'In Progress' },
      { localState: 'IN_PROGRESS', githubStatus: 'In Progress' },
      { localState: 'TESTING', githubStatus: 'In Review' },
      { localState: 'DONE', githubStatus: 'Done' },
      { localState: 'BLOCKED', githubStatus: 'Blocked' },
    ];
  }

  /**
   * Get GitHub status from local state
   */
  private getGitHubStatus(localState: string): string {
    const mapping = this.getStateMapping().find(m => 
      m.localState.toUpperCase() === localState.toUpperCase()
    );
    return mapping?.githubStatus || 'Backlog';
  }

  /**
   * Sync task state to GitHub Project
   */
  async syncTaskStateToGitHub(
    workspacePath: string,
    taskId: string
  ): Promise<void> {
    try {
      // Get project
      const project = await projectService.getProjectByWorkspace(workspacePath);
      if (!project || !project.project.githubProjectId) {
        logger.info('⚠️  GitHub Project not configured, skipping sync');
        return;
      }
      const projectOwner = this.getProjectOwner(project.project);
      if (!projectOwner) {
        logger.info('⚠️  GitHub project owner not configured, skipping sync');
        return;
      }

      // Get task
      const task = await taskService.getTask(workspacePath, taskId);
      if (!task || !task.githubItemId) {
        logger.info('⚠️  Task not linked to GitHub, skipping sync');
        return;
      }

      // Get project number (GitHub CLI uses number, not ID)
      const projects = await githubCLI.listProjects(projectOwner);
      const ghProject = projects.find((p: any) => p.id === project.project.githubProjectId);
      
      if (!ghProject) {
        logger.info('⚠️  GitHub project not found, skipping sync');
        return;
      }

      const projectNumber = ghProject.number;

      // Get project fields to find the status field and option IDs.
      let fields:
        | Array<{ id: string; name: string; type: string; options?: Array<{ id: string; name: string }> }>
        | undefined;
      try {
        fields = await githubCLI.getProjectFields(projectNumber.toString(), projectOwner);
      } catch {
        fields = undefined;
      }
      let statusFieldId: string | undefined;
      let statusOptionId: string | undefined;

      // Get GitHub status
      const githubStatus = this.getGitHubStatus(task.state);

      if (fields && Array.isArray(fields) && fields.length > 0) {
        const statusField = fields.find((f) =>
          f.name?.toLowerCase?.() === 'status' ||
          f.name?.toLowerCase?.() === 'state'
        );
        statusFieldId = statusField?.id;
        statusOptionId = statusField?.options?.find((opt) =>
          opt.name?.toLowerCase?.() === githubStatus.toLowerCase() ||
          opt.name?.toLowerCase?.() === githubStatus.toLowerCase().replace(' ', '-')
        )?.id;
      }

      if (statusFieldId && statusOptionId) {
        await githubCLI.updateItemField(
          projectNumber.toString(),
          task.githubItemId,
          statusFieldId,
          statusOptionId
        );
      } else {
        await githubCLI.setItemStatus(projectNumber.toString(), task.githubItemId, githubStatus, projectOwner);
      }

      logger.info(`✅ Synced task state to GitHub: ${task.state} → ${githubStatus}`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.warn(`⚠️  Failed to sync task state to GitHub: ${errorMessage}`);
      // Don't throw - sync failures shouldn't break the flow
    }
  }

  /**
   * Sync multiple tasks to GitHub
   */
  async syncMultipleTasksToGitHub(
    workspacePath: string,
    taskIds: string[]
  ): Promise<void> {
    for (const taskId of taskIds) {
      await this.syncTaskStateToGitHub(workspacePath, taskId);
      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
}

export const githubSyncService = new GitHubSyncService();
