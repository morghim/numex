/**
 * GitHub Sync Service
 * Handles syncing task state changes to GitHub Projects
 */

import { projectService } from './project.service.js';
import { taskService } from './task.service.js';
import { githubCLI } from './github-cli.service.js';
import { logger } from '../utils/logger.js';

export interface StateMapping {
  localState: string;
  githubStatus: string;
}

export class GitHubSyncService {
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

      // Get task
      const task = await taskService.getTask(workspacePath, taskId);
      if (!task || !task.githubItemId) {
        logger.info('⚠️  Task not linked to GitHub, skipping sync');
        return;
      }

      // Get project number (GitHub CLI uses number, not ID)
      const projects = await githubCLI.listProjects('morghim');
      const ghProject = projects.find((p: any) => p.id === project.project.githubProjectId);
      
      if (!ghProject) {
        logger.info('⚠️  GitHub project not found, skipping sync');
        return;
      }

      const projectNumber = ghProject.number;

      // Get project fields to find status field (need to check if getProjectFields needs owner)
      // For now, try without owner first
      let fields;
      try {
        fields = await githubCLI.getProjectFields(projectNumber.toString());
      } catch {
        // If that fails, we'll skip sync
        logger.info('⚠️  Could not get project fields, skipping sync');
        return;
      }
      const statusField = fields.find((f: any) => 
        f.name.toLowerCase() === 'status' ||
        f.name.toLowerCase() === 'state'
      );

      if (!statusField || !statusField.options) {
        logger.info('⚠️  Status field not found in GitHub Project, skipping sync');
        return;
      }

      // Get GitHub status
      const githubStatus = this.getGitHubStatus(task.state);
      
      // Find matching option ID
      const statusOption = statusField.options.find((opt: any) =>
        opt.name.toLowerCase() === githubStatus.toLowerCase() ||
        opt.name.toLowerCase() === githubStatus.toLowerCase().replace(' ', '-')
      );

      if (!statusOption) {
        logger.info(`⚠️  Status option "${githubStatus}" not found in GitHub Project, skipping sync`);
        return;
      }

      // Update GitHub project item field (use project number)
      await githubCLI.updateItemField(
        projectNumber.toString(),
        task.githubItemId,
        statusField.id,
        statusOption.id
      );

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
