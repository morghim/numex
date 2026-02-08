/**
 * Knowledge Base Service
 * Business logic for knowledge base management
 */

import { createProjectDatabase } from '../database/db.js';
import { logger } from '../utils/logger.js';
import { embeddingService } from './embedding.service.js';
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

      const entry = kbRepo.create({
        ...input,
        projectId: project.id,
      });

      // Auto-generate embedding for semantic search (non-blocking, non-fatal)
      try {
        const textToEmbed = typeof input.content === 'string'
          ? input.content
          : JSON.stringify(input.content);
        const vector = await embeddingService.embed(textToEmbed);
        if (vector) {
          kbRepo.upsertEmbedding(entry.id, vector);
        }
      } catch (embedError: any) {
        logger.warn(`⚠️ Could not generate embedding for KB entry ${entry.id}: ${embedError.message}`);
      }

      return entry;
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
   * Search entries using hybrid ranking (text + semantic).
   * Runs both searches in parallel, combines results with weighted scoring,
   * deduplicates, and returns sorted by combined relevance.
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

      // Run text search and semantic search in parallel
      const textSearchPromise = Promise.resolve(kbRepo.search(project.id, query, contentType));
      const semanticSearchPromise = (async () => {
        try {
          const vector = await embeddingService.embed(query);
          if (vector) {
            return kbRepo.semanticSearch(project.id, vector, contentType, 20);
          }
        } catch (semanticError: any) {
          logger.warn(`⚠️ Semantic search failed: ${semanticError.message}`);
        }
        return [];
      })();

      const [textResults, semanticResults] = await Promise.all([textSearchPromise, semanticSearchPromise]);

      // If only one source has results, return that
      if (textResults.length === 0 && semanticResults.length === 0) {
        return [];
      }
      if (textResults.length === 0) {
        return semanticResults;
      }
      if (semanticResults.length === 0) {
        return textResults;
      }

      // Hybrid ranking: combine and score
      const TEXT_WEIGHT = 0.6;
      const SEMANTIC_WEIGHT = 0.4;
      const scoreMap = new Map<string, { entry: KnowledgeBaseEntry; score: number }>();

      // Score text results by position (higher rank = higher score)
      textResults.forEach((entry, idx) => {
        const textScore = 1 - (idx / Math.max(textResults.length, 1));
        scoreMap.set(entry.id, {
          entry,
          score: TEXT_WEIGHT * textScore,
        });
      });

      // Score semantic results by position and merge
      semanticResults.forEach((entry, idx) => {
        const semanticScore = 1 - (idx / Math.max(semanticResults.length, 1));
        // Boost if semantic result also has a distance field
        const distanceBoost = 'distance' in entry
          ? (1 - Math.min((entry as any).distance, 1))
          : semanticScore;
        const weightedSemantic = SEMANTIC_WEIGHT * distanceBoost;

        const existing = scoreMap.get(entry.id);
        if (existing) {
          // Entry found in both — combine scores
          existing.score += weightedSemantic;
        } else {
          scoreMap.set(entry.id, {
            entry,
            score: weightedSemantic,
          });
        }
      });

      // Sort by combined score (descending) and return entries
      return Array.from(scoreMap.values())
        .sort((a, b) => b.score - a.score)
        .map(({ entry }) => entry)
        .slice(0, 20);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Semantic search using vector similarity
   */
  async semanticSearch(
    workspacePath: string,
    query: string,
    contentType?: string,
    limit: number = 20
  ): Promise<Array<KnowledgeBaseEntry & { distance: number }>> {
    const vector = await embeddingService.embed(query);
    if (!vector) {
      logger.warn('⚠️ Embedding service unavailable, cannot perform semantic search');
      return [];
    }

    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
      if (!project) {
        return [];
      }

      return kbRepo.semanticSearch(project.id, vector, contentType, limit);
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
