/**
 * Sync Service
 * Handles synchronization between GitHub Projects and local database
 */

import * as path from 'path';
import { logger } from '../utils/logger.js';
import { createProjectDatabase } from '../database/db.js';
import { ProjectRepository } from '../database/repositories/project.repository.js';
import { TaskRepository, CreateTaskInput } from '../database/repositories/task.repository.js';
import { githubCLI, GitHubProjectItem } from './github-cli.service.js';

export interface SyncState {
  projectId: string;
  lastSyncAt: Date | null;
  syncStatus: 'syncing' | 'synced' | 'error';
  lastGitHubItemId: string | null;
  errorMessage: string | null;
}

export interface SyncResult {
  success: boolean;
  itemsProcessed: number;
  itemsCreated: number;
  itemsUpdated: number;
  errors: string[];
}

export class SyncService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    return createProjectDatabase(workspacePath);
  }

  /**
   * Sync from GitHub Projects to local database
   */
  async syncFromGitHub(workspacePath: string): Promise<SyncResult> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    const result: SyncResult = {
      success: true,
      itemsProcessed: 0,
      itemsCreated: 0,
      itemsUpdated: 0,
      errors: [],
    };

    try {
      const projectRepo = new ProjectRepository(dbManager);
      const taskRepo = new TaskRepository(dbManager);

      // Get project
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === resolvedPath);
      if (!project) {
        throw new Error('Project not found');
      }

      if (!project.githubProjectId) {
        throw new Error('GitHub Project ID not configured');
      }

      // Update sync state to syncing
      this.updateSyncState(dbManager, project.id, {
        syncStatus: 'syncing',
        lastSyncAt: new Date(),
      });

      // Fetch items from GitHub (need project number, not ID)
      // Get project number from project ID
      const ghProjects = await githubCLI.listProjects('morghim');
      logger.info('DEBUG: Found projects:', ghProjects.length);
      const ghProject = ghProjects.find((p: any) => p.id === project.githubProjectId);
      
      if (!ghProject) {
        logger.error('DEBUG: Project ID not found:', project.githubProjectId);
        logger.error('DEBUG: Available project IDs:', ghProjects.map((p: any) => p.id));
        throw new Error(`GitHub Project not found. Looking for: ${project.githubProjectId}`);
      }

      logger.info('DEBUG: Found project, number:', ghProject.number);
      const projectNumber = ghProject.number;
      const items = await githubCLI.listProjectItems(projectNumber.toString(), 'morghim');
      logger.info('DEBUG: Found items:', items.length);
      result.itemsProcessed = items.length;

      // Process each item
      for (const item of items) {
        try {
          await this.processGitHubItem(dbManager, project.id, item, taskRepo);
          result.itemsCreated++;
        } catch (error: unknown) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          result.errors.push(`Failed to process item ${item.id}: ${errorMessage}`);
          result.success = false;
        }
      }

      // Update sync state to synced
      this.updateSyncState(dbManager, project.id, {
        syncStatus: 'synced',
        lastSyncAt: new Date(),
        lastGitHubItemId: items.length > 0 ? items[items.length - 1].id : null,
        errorMessage: result.errors.length > 0 ? result.errors.join('; ') : null,
      });

      return result;
    } catch (error: unknown) {
      // Update sync state to error
      const projects = new ProjectRepository(dbManager).getAll();
      const project = projects.find((p) => p.workspacePath === resolvedPath);
      const errorMessage = error instanceof Error ? error.message : (error ? String(error) : 'Unknown error');
      
      logger.error('Sync error:', errorMessage);
      if (error instanceof Error && error.stack) {
        logger.error('Stack:', error.stack);
      }
      
      if (project) {
        this.updateSyncState(dbManager, project.id, {
          syncStatus: 'error',
          errorMessage,
        });
      }

      result.success = false;
      result.errors.push(errorMessage);
      return result;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Process a GitHub Project item
   */
  private async processGitHubItem(
    dbManager: ReturnType<typeof createProjectDatabase>,
    projectId: string,
    item: GitHubProjectItem,
    taskRepo: TaskRepository
  ): Promise<void> {
    if (!projectId || typeof projectId !== 'string') {
      throw new Error('Invalid project ID');
    }
    if (!item || !item.id) {
      throw new Error('Invalid GitHub item');
    }
    // Extract state from field values or status field
    // GitHub CLI v2 returns status directly, v1 returns in fieldValues
    let state = 'backlog';
    if ((item as any).status) {
      // New format: status is direct property
      state = (item as any).status.toLowerCase();
    } else if (item.fieldValues && Array.isArray(item.fieldValues)) {
      // Old format: status in fieldValues
      const stateField = item.fieldValues.find((fv) => fv.field.name.toLowerCase() === 'status');
      state = stateField?.value?.toLowerCase() || 'backlog';
    }

    // Extract priority
    let priority = null;
    if (item.fieldValues && Array.isArray(item.fieldValues)) {
      const priorityField = item.fieldValues.find((fv) => fv.field.name.toLowerCase() === 'priority');
      priority = priorityField?.value || null;
    }

    // Extract assigned agent
    let assignedAgent = null;
    if (item.fieldValues && Array.isArray(item.fieldValues)) {
      const agentField = item.fieldValues.find((fv) => fv.field.name.toLowerCase() === 'agent');
      assignedAgent = agentField?.value || null;
    }

    // Check if task already exists
    const existingTask = taskRepo.getByGitHubItemId(item.id);

    // Handle different content formats
    const content = item.content || (item as any);
    const issueNumber = content.number || (item as any).number;
    const title = content.title || (item as any).title || '';
    const body = content.body || (item as any).body || '';

    const taskData: CreateTaskInput = {
      projectId,
      githubItemId: item.id,
      githubIssueNumber: issueNumber,
      title: title,
      description: body,
      state: state.toUpperCase(),
      priority,
      assignedAgent,
    };

    if (existingTask) {
      // Update existing task
      taskRepo.update(existingTask.id, taskData);
    } else {
      // Create new task
      taskRepo.create(taskData);
    }
  }

  /**
   * Sync to GitHub Projects (update GitHub from local database)
   */
  async syncToGitHub(workspacePath: string, taskId: string): Promise<void> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const projectRepo = new ProjectRepository(dbManager);
      const taskRepo = new TaskRepository(dbManager);

      // Get project
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === resolvedPath);
      if (!project || !project.githubProjectId) {
        throw new Error('GitHub Project not configured');
      }

      // Get task
      const task = taskRepo.getById(taskId);
      if (!task || !task.githubItemId) {
        throw new Error('Task not found or not linked to GitHub');
      }

      // Update GitHub item fields
      // Note: This requires knowing the field IDs from GitHub
      // For now, we'll need to fetch them first or store them in project config
      // This is a simplified version - full implementation would need field ID mapping

      // TODO: Implement field ID mapping and actual update
      logger.info(`Would update GitHub item ${task.githubItemId} with state: ${task.state}`);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get sync state
   */
  async getSyncState(workspacePath: string): Promise<SyncState | null> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const projectRepo = new ProjectRepository(dbManager);
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === resolvedPath);
      if (!project) {
        return null;
      }

      const stmt = dbManager.getDatabase().prepare(
        'SELECT * FROM sync_state WHERE project_id = ?'
      );
      
      interface SyncStateRow {
        project_id: string;
        last_sync_at: string | null;
        sync_status: string;
        last_github_item_id: string | null;
        error_message: string | null;
      }
      
      const row = stmt.get(project.id) as SyncStateRow | undefined;

      if (!row) {
        return {
          projectId: project.id,
          lastSyncAt: null,
          syncStatus: 'synced',
          lastGitHubItemId: null,
          errorMessage: null,
        };
      }

      return {
        projectId: row.project_id,
        lastSyncAt: row.last_sync_at ? new Date(row.last_sync_at) : null,
        syncStatus: row.sync_status as 'syncing' | 'synced' | 'error',
        lastGitHubItemId: row.last_github_item_id,
        errorMessage: row.error_message,
      };
    } finally {
      dbManager.close();
    }
  }

  /**
   * Update sync state
   */
  private updateSyncState(
    dbManager: ReturnType<typeof createProjectDatabase>,
    projectId: string,
    updates: Partial<SyncState>
  ): void {
    if (!projectId || typeof projectId !== 'string') {
      throw new Error('Invalid project ID');
    }
    const db = dbManager.getDatabase();
    const stmt = db.prepare(`
      INSERT INTO sync_state (project_id, last_sync_at, sync_status, last_github_item_id, error_message)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(project_id) DO UPDATE SET
        last_sync_at = COALESCE(excluded.last_sync_at, sync_state.last_sync_at),
        sync_status = COALESCE(excluded.sync_status, sync_state.sync_status),
        last_github_item_id = COALESCE(excluded.last_github_item_id, sync_state.last_github_item_id),
        error_message = COALESCE(excluded.error_message, sync_state.error_message)
    `);

    stmt.run(
      projectId,
      updates.lastSyncAt?.toISOString() || null,
      updates.syncStatus || 'synced',
      updates.lastGitHubItemId || null,
      updates.errorMessage || null
    );
  }
}

export const syncService = new SyncService();
