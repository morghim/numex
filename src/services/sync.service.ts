/**
 * Sync Service
 * Handles synchronization between GitHub Projects and local database
 */

import { createProjectDatabase } from '../database/db';
import { ProjectRepository } from '../database/repositories/project.repository';
import { TaskRepository, CreateTaskInput } from '../database/repositories/task.repository';
import { githubCLI, GitHubProjectItem } from './github-cli.service';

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
    const dbManager = this.getDbManager(workspacePath);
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
      const project = projects.find((p) => p.workspacePath === workspacePath);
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

      // Fetch items from GitHub
      const items = await githubCLI.listProjectItems(project.githubProjectId);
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
      const project = projects.find((p) => p.workspacePath === workspacePath);
      const errorMessage = error instanceof Error ? error.message : String(error);
      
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
    // Extract state from field values
    const stateField = item.fieldValues.find((fv) => fv.field.name.toLowerCase() === 'status');
    const state = stateField?.value || 'backlog';

    // Extract priority
    const priorityField = item.fieldValues.find((fv) => fv.field.name.toLowerCase() === 'priority');
    const priority = priorityField?.value || null;

    // Extract assigned agent
    const agentField = item.fieldValues.find((fv) => fv.field.name.toLowerCase() === 'agent');
    const assignedAgent = agentField?.value || null;

    // Check if task already exists
    const existingTask = taskRepo.getByGitHubItemId(item.id);

    const taskData: CreateTaskInput = {
      projectId,
      githubItemId: item.id,
      githubIssueNumber: item.content.number,
      title: item.content.title,
      description: item.content.body,
      state,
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
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const projectRepo = new ProjectRepository(dbManager);
      const taskRepo = new TaskRepository(dbManager);

      // Get project
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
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
      console.log(`Would update GitHub item ${task.githubItemId} with state: ${task.state}`);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get sync state
   */
  async getSyncState(workspacePath: string): Promise<SyncState | null> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const projectRepo = new ProjectRepository(dbManager);
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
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
