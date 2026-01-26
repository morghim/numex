/**
 * Task Service
 * Business logic for task management
 */

import path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { TaskRepository, CreateTaskInput, Task } from '../database/repositories/task.repository.js';
import { AgentRepository } from '../database/repositories/agent.repository.js';
import { taskAnalysisService, TaskAnalysis } from './task-analysis.service.js';

export interface TaskWithAgent extends Task {
  agent?: {
    id: string;
    type: string;
    name: string;
  } | null;
}

export class TaskService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    // Resolve path to ensure consistency with stored project paths
    const resolvedPath = path.resolve(workspacePath);
    return createProjectDatabase(resolvedPath);
  }

  /**
   * Create a new task
   */
  async createTask(workspacePath: string, input: CreateTaskInput): Promise<Task> {
    // Resolve path for consistency
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      
      // Analyze task if description provided
      if (input.description) {
        const tempTask: Task = {
          id: input.id || 'temp',
          projectId: input.projectId,
          githubItemId: input.githubItemId || null,
          githubIssueNumber: input.githubIssueNumber || null,
          title: input.title,
          description: input.description,
          state: input.state || 'pending',
          priority: input.priority || null,
          assignedAgent: null,
          workspacePath: null,
          sessionId: null,
          filesToModify: input.filesToModify || [],
          filesToRead: input.filesToRead || [],
          filesToIgnore: input.filesToIgnore || [],
          dependencies: input.dependencies || [],
          blockers: input.blockers || [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        const analysis = taskAnalysisService.analyzeTask(tempTask);
        
        // Auto-set priority if not provided
        if (!input.priority) {
          input.priority = analysis.suggestedPriority;
        }

        // Auto-detect dependencies if not provided
        if (!input.dependencies || input.dependencies.length === 0) {
          const allTasks = taskRepo.getByProject(input.projectId);
          const detectedDeps = taskAnalysisService.detectDependencies(tempTask, allTasks);
          input.dependencies = detectedDeps
            .filter((d) => d.type === 'depends-on')
            .map((d) => d.taskId);
        }
      }

      const task = taskRepo.create(input);
      return task;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Analyze task
   */
  async analyzeTask(workspacePath: string, taskId: string): Promise<TaskAnalysis> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      const task = taskRepo.getById(taskId);

      if (!task) {
        throw new Error(`Task ${taskId} not found`);
      }

      // Get all tasks for dependency detection
      const allTasks = taskRepo.getByProject(task.projectId);

      return taskAnalysisService.analyzeTask(task, allTasks);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get task by ID
   */
  async getTask(workspacePath: string, taskId: string): Promise<TaskWithAgent | null> {
    // Resolve path for consistency
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      const agentRepo = new AgentRepository(dbManager);

      const task = taskRepo.getById(taskId);
      if (!task) {
        return null;
      }

      let agent = null;
      if (task.assignedAgent) {
        const agentData = agentRepo.getById(task.assignedAgent);
        if (agentData) {
          agent = {
            id: agentData.id,
            type: agentData.type,
            name: agentData.name,
          };
        }
      }

      return {
        ...task,
        agent,
      };
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get tasks by project
   */
  async getTasksByProject(workspacePath: string, state?: string): Promise<TaskWithAgent[]> {
    // Resolve workspace path to ensure consistent matching with stored paths
    const resolvedWorkspacePath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedWorkspacePath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      const agentRepo = new AgentRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Get project to find project ID
      // Use resolved path to match with stored project paths
      const projects = projectRepo.getAll();
      const project = projects.find((p) => {
        // Compare resolved paths to handle symlinks and relative paths
        const storedPath = path.resolve(p.workspacePath);
        return storedPath === resolvedWorkspacePath;
      });
      if (!project) {
        return [];
      }

      const tasks = taskRepo.getByProject(project.id, state);
      const agents = agentRepo.getByProject(project.id);

      // Map tasks with agent info
      return tasks.map((task) => {
        let agent = null;
        if (task.assignedAgent) {
          const agentData = agents.find((a) => a.id === task.assignedAgent);
          if (agentData) {
            agent = {
              id: agentData.id,
              type: agentData.type,
              name: agentData.name,
            };
          }
        }

        return {
          ...task,
          agent,
        };
      });
    } finally {
      dbManager.close();
    }
  }

  /**
   * Update task state
   */
  async updateTaskState(
    workspacePath: string,
    taskId: string,
    newState: string
  ): Promise<Task | null> {
    // Resolve path for consistency
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      const updatedTask = taskRepo.update(taskId, { state: newState });

      // Auto-sync to GitHub if task is linked
      if (updatedTask && updatedTask.githubItemId) {
        try {
          const { githubSyncService } = await import('./github-sync.service.js');
          // Sync asynchronously (don't wait)
          githubSyncService.syncTaskStateToGitHub(workspacePath, taskId).catch((error) => {
            console.warn(`Failed to sync task state to GitHub: ${error}`);
          });
        } catch (syncError) {
          // Ignore sync errors - don't fail the state update
          console.warn(`Could not sync to GitHub: ${syncError}`);
        }
      }

      return updatedTask;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Assign task to agent
   */
  async assignTask(
    workspacePath: string,
    taskId: string,
    agentId: string
  ): Promise<Task | null> {
    // Resolve path for consistency
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      return taskRepo.update(taskId, { assignedAgent: agentId });
    } finally {
      dbManager.close();
    }
  }

  /**
   * Update task
   */
  async updateTask(
    workspacePath: string,
    taskId: string,
    updates: Partial<CreateTaskInput>
  ): Promise<Task | null> {
    // Resolve path for consistency
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      return taskRepo.update(taskId, updates);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Delete task
   */
  async deleteTask(workspacePath: string, taskId: string): Promise<void> {
    // Resolve path for consistency
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      taskRepo.delete(taskId);
    } finally {
      dbManager.close();
    }
  }
}

export const taskService = new TaskService();
