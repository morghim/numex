/**
 * Task Service
 * Business logic for task management
 */

import path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { TaskRepository, CreateTaskInput, Task } from '../database/repositories/task.repository.js';
import { AgentRepository } from '../database/repositories/agent.repository.js';
import { taskAnalysisService, TaskAnalysis } from './task-analysis.service.js';
import { logger } from '../utils/logger.js';
import { mapWorkspacePath } from '../utils/workspace-path.js';

/**
 * Caller context for tracking where task service is called from
 */
export interface TaskServiceCallerContext {
  workflowName?: string; // e.g., 'planningWorkflow', 'agentCoordinationWorkflow'
  activityName?: string; // e.g., 'createTaskActivity', 'getTaskActivity'
  source?: string; // e.g., 'webhook-server', 'cli', 'direct'
  workspaceSource?: string; // Where workspacePath came from (e.g., 'workspaceContext', 'config.workspacePath', 'input.workspacePath')
  additionalInfo?: Record<string, any>; // Additional context
}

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
    // Map workspace path first (for Docker consistency)
    const mappedPath = mapWorkspacePath(workspacePath);
    // Then resolve to absolute path
    const resolvedPath = path.resolve(mappedPath);
    return createProjectDatabase(resolvedPath);
  }

  /**
   * Create a new task
   */
  async createTask(
    workspacePath: string,
    input: CreateTaskInput,
    callerContext?: TaskServiceCallerContext
  ): Promise<Task> {
    // First, try to get workspacePath from input (like projectId)
    const workspacePathFromInput = (input as any).workspacePath;
    const actualWorkspacePath = workspacePathFromInput || workspacePath;
    const workspacePathSource = workspacePathFromInput ? 'input.workspacePath' : 'parameter';
    
    // Map workspace path for consistency
    const mappedWorkspacePath = mapWorkspacePath(actualWorkspacePath);
    const resolvedPath = path.resolve(mappedWorkspacePath);
    
    // Log all input parameters received
    logger.info('📋 [TaskService] Input parameters received', {
      fullInput: JSON.stringify(input, null, 2),
      inputKeys: Object.keys(input),
      hasWorkspacePathInInput: !!workspacePathFromInput,
      workspacePathFromInput: workspacePathFromInput || 'NOT_IN_INPUT',
      workspacePathParameter: workspacePath,
      workspacePathSource,
      actualWorkspacePath,
      mappedWorkspacePath,
      resolvedPath,
    });
    
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('📋 [TaskService] Input parameters received:');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log(`   Full Input: ${JSON.stringify(input, null, 2)}`);
    console.log(`   Input Keys: ${Object.keys(input).join(', ')}`);
    console.log(`   Has workspacePath in input: ${!!workspacePathFromInput ? 'YES ✅' : 'NO ❌'}`);
    console.log(`   workspacePath from input: ${workspacePathFromInput || 'NOT_IN_INPUT'}`);
    console.log(`   workspacePath parameter: ${workspacePath}`);
    console.log(`   workspacePath source: ${workspacePathSource}`);
    console.log(`   Actual workspacePath used: ${actualWorkspacePath}`);
    console.log(`   Mapped workspacePath: ${mappedWorkspacePath}`);
    console.log(`   Resolved path: ${resolvedPath}`);
    console.log('═══════════════════════════════════════════════════════════════');
    
    // Detailed logging with caller context
    logger.info('📝 [TaskService] createTask called', {
      workspacePath: actualWorkspacePath,
      workspacePathFromInput: workspacePathFromInput || 'NOT_IN_INPUT',
      workspacePathParameter: workspacePath,
      workspacePathSource,
      mappedWorkspacePath,
      workspacePathResolved: resolvedPath,
      workspacePathType: typeof actualWorkspacePath,
      workspacePathLength: actualWorkspacePath?.length || 0,
      workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
      callerContext: {
        workflowName: callerContext?.workflowName || 'NOT_PROVIDED',
        activityName: callerContext?.activityName || 'NOT_PROVIDED',
        source: callerContext?.source || 'NOT_PROVIDED',
        workspaceSource: callerContext?.workspaceSource || 'NOT_PROVIDED',
        additionalInfo: callerContext?.additionalInfo || {},
      },
      inputDetails: {
        projectId: input.projectId || 'NOT_PROVIDED',
        title: input.title || 'NOT_PROVIDED',
        githubIssueNumber: input.githubIssueNumber || 'NOT_PROVIDED',
        state: input.state || 'NOT_PROVIDED',
        priority: input.priority || 'NOT_PROVIDED',
      },
      timestamp: new Date().toISOString(),
      status: 'TASK_SERVICE_CREATE_START',
    });
    
    // Validate projectId
    if (!input.projectId) {
      logger.error('❌ [TaskService] Project ID is missing', {
        workspacePath: actualWorkspacePath,
        mappedWorkspacePath,
        workspacePathResolved: resolvedPath,
        workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
        callerContext: callerContext || {},
        status: 'TASK_CREATION_FAILED - MISSING_PROJECT_ID',
      });
      throw new Error('Project ID is required to create a task');
    }
    
    const dbManager = this.getDbManager(mappedWorkspacePath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      
      // Verify project exists in database
      const { ProjectRepository } = await import('../database/repositories/project.repository.js');
      const projectRepo = new ProjectRepository(dbManager);
      const project = projectRepo.getById(input.projectId);
      
      if (!project) {
        logger.error('❌ [TaskService] Project not found in database', {
          workspacePath: actualWorkspacePath,
          mappedWorkspacePath,
          workspacePathResolved: resolvedPath,
          workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
          projectId: input.projectId,
          availableProjects: projectRepo.getAll().map(p => ({ id: p.id, name: p.name })),
          callerContext: callerContext || {},
          status: 'TASK_CREATION_FAILED - PROJECT_NOT_FOUND',
        });
        throw new Error(`Project with ID '${input.projectId}' not found in database. FOREIGN KEY constraint will fail.`);
      }
      
      logger.info('✅ [TaskService] Project verified in database', {
        workspacePath: actualWorkspacePath,
        mappedWorkspacePath,
        workspacePathResolved: resolvedPath,
        workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
        projectId: project.id,
        projectName: project.name,
        callerContext: callerContext || {},
        status: 'PROJECT_VERIFIED',
      });
      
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
      
      logger.info('✅ [TaskService] Task created successfully', {
        workspacePath,
        workspacePathResolved: resolvedPath,
        workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
        taskId: task.id,
        title: task.title,
        projectId: task.projectId,
        state: task.state,
        callerContext: callerContext || {},
        status: 'TASK_CREATED',
      });
      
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
  async getTask(
    workspacePath: string,
    taskId: string,
    callerContext?: TaskServiceCallerContext
  ): Promise<TaskWithAgent | null> {
    // Resolve path for consistency
    const resolvedPath = path.resolve(workspacePath);
    
    logger.info('🔍 [TaskService] getTask called', {
      workspacePath,
      workspacePathResolved: resolvedPath,
      workspacePathType: typeof workspacePath,
      workspacePathLength: workspacePath?.length || 0,
      workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
      taskId,
      callerContext: {
        workflowName: callerContext?.workflowName || 'NOT_PROVIDED',
        activityName: callerContext?.activityName || 'NOT_PROVIDED',
        source: callerContext?.source || 'NOT_PROVIDED',
        workspaceSource: callerContext?.workspaceSource || 'NOT_PROVIDED',
        additionalInfo: callerContext?.additionalInfo || {},
      },
      timestamp: new Date().toISOString(),
      status: 'TASK_SERVICE_GET_START',
    });
    
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      const agentRepo = new AgentRepository(dbManager);

      const task = taskRepo.getById(taskId);
      if (!task) {
        logger.warn('⚠️ [TaskService] Task not found', {
          workspacePath,
          workspacePathResolved: resolvedPath,
          workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
          taskId,
          callerContext: callerContext || {},
          status: 'TASK_NOT_FOUND',
        });
        return null;
      }
      
      logger.info('✅ [TaskService] Task found', {
        workspacePath,
        workspacePathResolved: resolvedPath,
        workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
        taskId: task.id,
        title: task.title,
        state: task.state,
        assignedAgent: task.assignedAgent || 'NONE',
        callerContext: callerContext || {},
        status: 'TASK_FOUND',
      });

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
    newState: string,
    callerContext?: TaskServiceCallerContext
  ): Promise<Task | null> {
    // Resolve path for consistency
    const resolvedPath = path.resolve(workspacePath);
    
    logger.info('🔄 [TaskService] updateTaskState called', {
      workspacePath,
      workspacePathResolved: resolvedPath,
      workspacePathType: typeof workspacePath,
      workspacePathLength: workspacePath?.length || 0,
      workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
      taskId,
      newState,
      callerContext: {
        workflowName: callerContext?.workflowName || 'NOT_PROVIDED',
        activityName: callerContext?.activityName || 'NOT_PROVIDED',
        source: callerContext?.source || 'NOT_PROVIDED',
        workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
        additionalInfo: callerContext?.additionalInfo || {},
      },
      timestamp: new Date().toISOString(),
      status: 'TASK_SERVICE_UPDATE_STATE_START',
    });
    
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
    agentId: string,
    callerContext?: TaskServiceCallerContext
  ): Promise<Task | null> {
    // Resolve path for consistency
    const resolvedPath = path.resolve(workspacePath);
    
    logger.info('📌 [TaskService] assignTask called', {
      workspacePath,
      workspacePathResolved: resolvedPath,
      workspacePathType: typeof workspacePath,
      workspacePathLength: workspacePath?.length || 0,
      workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
      taskId,
      agentId,
      callerContext: {
        workflowName: callerContext?.workflowName || 'NOT_PROVIDED',
        activityName: callerContext?.activityName || 'NOT_PROVIDED',
        source: callerContext?.source || 'NOT_PROVIDED',
        workspaceSource: callerContext?.workspaceSource || 'UNKNOWN',
        additionalInfo: callerContext?.additionalInfo || {},
      },
      timestamp: new Date().toISOString(),
      status: 'TASK_SERVICE_ASSIGN_START',
    });
    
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
