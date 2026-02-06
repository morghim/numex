/**
 * Knowledge Base Service
 * Business logic for knowledge base management
 */

import { createProjectDatabase } from '../database/db.js';
import { logger } from '../utils/logger.js';
import {
  KnowledgeBaseRepository,
  KnowledgeBaseEntry,
  CreateKnowledgeBaseInput,
} from '../database/repositories/knowledge-base.repository.js';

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
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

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
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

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
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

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
      const taskRepo = new (await import('../database/repositories/task.repository.js')).TaskRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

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

  /**
   * Share knowledge between agents (real-time update)
   */
  async shareKnowledgeWithAgents(
    workspacePath: string,
    fromAgentId: string,
    toAgentIds: string[],
    knowledge: CreateKnowledgeBaseInput
  ): Promise<KnowledgeBaseEntry> {
    // Add entry to knowledge base
    const entry = await this.addEntry(workspacePath, {
      ...knowledge,
      agentId: fromAgentId,
      metadata: {
        ...knowledge.metadata,
        sharedWith: toAgentIds,
        sharedAt: new Date().toISOString(),
      },
    });

    logger.info(`📤 Knowledge shared from agent ${fromAgentId} to ${toAgentIds.length} agent(s)`);
    return entry;
  }

  /**
   * Get knowledge shared with an agent
   */
  async getSharedKnowledge(
    workspacePath: string,
    agentId: string
  ): Promise<KnowledgeBaseEntry[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Get project to find project ID
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
      if (!project) {
        return [];
      }

      // Get all entries for this project
      const allEntries = kbRepo.getByProject(project.id);

      // Filter entries shared with this agent
      return allEntries.filter((entry: KnowledgeBaseEntry) => {
        const metadata = entry.metadata as any;
        return (
          metadata?.sharedWith?.includes(agentId) ||
          entry.agentId === agentId // Also include own entries
        );
      });
    } finally {
      dbManager.close();
    }
  }

  /**
   * Resolve knowledge conflicts (versioning)
   */
  async resolveKnowledgeConflict(
    workspacePath: string,
    entryId1: string,
    entryId2: string,
    resolution: 'keep-newer' | 'merge' | 'keep-both'
  ): Promise<KnowledgeBaseEntry[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const entry1 = kbRepo.getById(entryId1);
      const entry2 = kbRepo.getById(entryId2);

      if (!entry1 || !entry2) {
        throw new Error('One or both entries not found');
      }

      switch (resolution) {
        case 'keep-newer': {
          const newer = entry1.createdAt > entry2.createdAt ? entry1 : entry2;
          const older = entry1.createdAt > entry2.createdAt ? entry2 : entry1;
          kbRepo.delete(older.id);
          return [newer];
        }
        case 'merge': {
          // Merge content (simplified - in production, use proper merge logic)
          const merged = kbRepo.create({
            projectId: entry1.projectId,
            agentId: entry1.agentId,
            taskId: entry1.taskId,
            contentType: entry1.contentType,
            content: {
              ...(entry1.content as any),
              ...(entry2.content as any),
              merged: true,
              sources: [entry1.id, entry2.id],
            },
            metadata: {
              ...(entry1.metadata as any),
              mergedAt: new Date().toISOString(),
            },
          });
          kbRepo.delete(entry1.id);
          kbRepo.delete(entry2.id);
          return [merged];
        }
        case 'keep-both': {
          // Mark both as versions by recreating with updated metadata
          kbRepo.delete(entry1.id);
          kbRepo.delete(entry2.id);
          const updated1 = kbRepo.create({
            projectId: entry1.projectId,
            agentId: entry1.agentId,
            taskId: entry1.taskId,
            contentType: entry1.contentType,
            content: entry1.content,
            metadata: {
              ...(entry1.metadata as any),
              version: 1,
              conflictResolved: true,
            },
          });
          const updated2 = kbRepo.create({
            projectId: entry2.projectId,
            agentId: entry2.agentId,
            taskId: entry2.taskId,
            contentType: entry2.contentType,
            content: entry2.content,
            metadata: {
              ...(entry2.metadata as any),
              version: 2,
              conflictResolved: true,
            },
          });
          return [updated1, updated2];
        }
        default:
          throw new Error(`Unknown resolution strategy: ${resolution}`);
      }
    } finally {
      dbManager.close();
    }
  }
}

export const knowledgeBaseService = new KnowledgeBaseService();
