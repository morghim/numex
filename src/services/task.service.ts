/**
 * Task Service
 * Business logic for task management
 */

import { createProjectDatabase } from '../database/db';
import { TaskRepository, CreateTaskInput, Task } from '../database/repositories/task.repository';
import { AgentRepository } from '../database/repositories/agent.repository';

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
    return createProjectDatabase(workspacePath);
  }

  /**
   * Create a new task
   */
  async createTask(workspacePath: string, input: CreateTaskInput): Promise<Task> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      const task = taskRepo.create(input);
      return task;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get task by ID
   */
  async getTask(workspacePath: string, taskId: string): Promise<TaskWithAgent | null> {
    const dbManager = this.getDbManager(workspacePath);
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
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      const agentRepo = new AgentRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository')).ProjectRepository(dbManager);

      // Get project to find project ID
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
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
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const taskRepo = new TaskRepository(dbManager);
      return taskRepo.update(taskId, { state: newState });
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
    const dbManager = this.getDbManager(workspacePath);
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
    const dbManager = this.getDbManager(workspacePath);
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
    const dbManager = this.getDbManager(workspacePath);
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
