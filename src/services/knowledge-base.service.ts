/**
 * Knowledge Base Service
 * Business logic for knowledge base management
 */

import { createProjectDatabase } from '../database/db';
import {
  KnowledgeBaseRepository,
  KnowledgeBaseEntry,
  CreateKnowledgeBaseInput,
} from '../database/repositories/knowledge-base.repository';

export class KnowledgeBaseService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    return createProjectDatabase(workspacePath);
  }

  /**
   * Add entry to knowledge base
   */
  async addEntry(
    workspacePath: string,
    input: CreateKnowledgeBaseInput
  ): Promise<KnowledgeBaseEntry> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository')).ProjectRepository(dbManager);

      // Get project to find project ID
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
      if (!project) {
        throw new Error('Project not found');
      }

      return kbRepo.create({
        ...input,
        projectId: project.id,
      });
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get entry by ID
   */
  async getEntry(workspacePath: string, entryId: string): Promise<KnowledgeBaseEntry | null> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      return kbRepo.getById(entryId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get entries by project
   */
  async getEntriesByProject(
    workspacePath: string,
    contentType?: string
  ): Promise<KnowledgeBaseEntry[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository')).ProjectRepository(dbManager);

      // Get project to find project ID
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
      if (!project) {
        return [];
      }

      return kbRepo.getByProject(project.id, contentType);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get entries by task
   */
  async getEntriesByTask(workspacePath: string, taskId: string): Promise<KnowledgeBaseEntry[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      return kbRepo.getByTask(taskId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get entries by agent
   */
  async getEntriesByAgent(workspacePath: string, agentId: string): Promise<KnowledgeBaseEntry[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      return kbRepo.getByAgent(agentId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Search entries
   */
  async searchEntries(
    workspacePath: string,
    query: string,
    contentType?: string
  ): Promise<KnowledgeBaseEntry[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository')).ProjectRepository(dbManager);

      // Get project to find project ID
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
      if (!project) {
        return [];
      }

      return kbRepo.search(project.id, query, contentType);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get entries for task context (relevant knowledge for a task)
   */
  async getTaskContext(workspacePath: string, taskId: string): Promise<KnowledgeBaseEntry[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const taskRepo = new (await import('../database/repositories/task.repository')).TaskRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository')).ProjectRepository(dbManager);

      // Get project to find project ID
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
      if (!project) {
        return [];
      }

      const task = taskRepo.getById(taskId);
      if (!task) {
        return [];
      }

      // Get entries for this task
      const taskEntries = kbRepo.getByTask(taskId);

      // Get entries for related tasks (dependencies)
      const relatedEntries: KnowledgeBaseEntry[] = [];
      for (const depId of task.dependencies) {
        const depEntries = kbRepo.getByTask(depId);
        relatedEntries.push(...depEntries);
      }

      // Get recent entries from same project (for context)
      const recentEntries = kbRepo.getByProject(project.id).slice(0, 10);

      // Combine and deduplicate
      const allEntries = [...taskEntries, ...relatedEntries, ...recentEntries];
      const uniqueEntries = Array.from(
        new Map(allEntries.map((e) => [e.id, e])).values()
      );

      return uniqueEntries;
    } finally {
      dbManager.close();
    }
  }

  /**
   * Delete entry
   */
  async deleteEntry(workspacePath: string, entryId: string): Promise<void> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      kbRepo.delete(entryId);
    } finally {
      dbManager.close();
    }
  }
}

export const knowledgeBaseService = new KnowledgeBaseService();
