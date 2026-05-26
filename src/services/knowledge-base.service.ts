/**
 * Knowledge Base Service
 * Business logic for knowledge base management
 */

import * as path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { logger } from '../utils/logger.js';
import { resolveWorkspacePath } from '../utils/workspace-path.js';
import { embeddingService } from './embedding.service.js';
import {
  KnowledgeBaseRepository,
  KnowledgeBaseEntry,
  CreateKnowledgeBaseInput,
} from '../database/repositories/knowledge-base.repository.js';
import type { Project } from '../database/repositories/project.repository.js';
import { retrievalRankingService, RetrievalFilters } from './retrieval-ranking.service.js';
import { experienceService } from './experience.service.js';

export class KnowledgeBaseService {
  /**
   * Get database manager for a project (expects already-resolved workspace path).
   */
  private getDbManager(workspacePath: string) {
    return createProjectDatabase(workspacePath);
  }

  /**
   * Find project by resolved path; compares using path resolution so stored path form doesn't matter.
   */
  private findProjectByResolvedPath(projects: Project[], resolvedPath: string): Project | undefined {
    return projects.find((p) => {
      try {
        return path.resolve(p.workspacePath) === resolvedPath;
      } catch {
        return false;
      }
    });
  }

  /**
   * Add entry to knowledge base
   */
  async addEntry(
    workspacePath: string,
    input: CreateKnowledgeBaseInput
  ): Promise<KnowledgeBaseEntry> {
    workspacePath = resolveWorkspacePath(workspacePath);
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Get project to find project ID (path-resilient lookup)
      const projects = projectRepo.getAll();
      const project = this.findProjectByResolvedPath(projects, workspacePath);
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
    workspacePath = resolveWorkspacePath(workspacePath);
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
    workspacePath = resolveWorkspacePath(workspacePath);
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Get project to find project ID (path-resilient lookup)
      const projects = projectRepo.getAll();
      const project = this.findProjectByResolvedPath(projects, workspacePath);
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
    workspacePath = resolveWorkspacePath(workspacePath);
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
    workspacePath = resolveWorkspacePath(workspacePath);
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
    contentTypeOrFilters?: string | RetrievalFilters
  ): Promise<KnowledgeBaseEntry[]> {
    const filters: RetrievalFilters = typeof contentTypeOrFilters === 'string'
      ? { contentType: contentTypeOrFilters as KnowledgeBaseEntry['contentType'] }
      : (contentTypeOrFilters || {});

    const result = await this.searchEntriesWithTrace(workspacePath, query, filters);
    return result.entries;
  }

  async searchEntriesWithTrace(
    workspacePath: string,
    query: string,
    filters: RetrievalFilters = {}
  ): Promise<{ entries: KnowledgeBaseEntry[]; retrievalEventId?: string }> {
    workspacePath = resolveWorkspacePath(workspacePath);
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Get project to find project ID (path-resilient lookup)
      const projects = projectRepo.getAll();
      const project = this.findProjectByResolvedPath(projects, workspacePath);
      if (!project) {
        return { entries: [] };
      }

      // Run text search and semantic search in parallel
      const textSearchPromise = Promise.resolve(
        kbRepo.searchWithFilters(project.id, query, {
          ...filters,
          contentType: filters.contentType,
          limit: 50,
        })
      );
      const semanticSearchPromise = (async () => {
        try {
          const vector = await embeddingService.embed(query);
          if (vector) {
            return kbRepo.semanticSearch(project.id, vector, filters.contentType, 40, filters);
          }
        } catch (semanticError: any) {
          logger.warn(`⚠️ Semantic search failed: ${semanticError.message}`);
        }
        return [];
      })();

      const [textResults, semanticResults] = await Promise.all([textSearchPromise, semanticSearchPromise]);

      // If only one source has results, return that
      if (textResults.length === 0 && semanticResults.length === 0) {
        return { entries: [] };
      }

      const rankingStart = Date.now();
      const ranked = retrievalRankingService.rank(query, textResults, semanticResults, filters);
      const entries = ranked.map((r) => r.entry).slice(0, 20);
      kbRepo.markEntriesUsed(entries.map((e) => e.id));

      let retrievalEventId: string | undefined;
      try {
        retrievalEventId = await experienceService.logRetrievalTrace(workspacePath, {
          queryText: query,
          taskId: filters.taskId,
          agentId: filters.agentId,
          filters: filters as Record<string, unknown>,
          resultEntryIds: entries.map((e) => e.id),
          policyBreakdown: {
            top: ranked.slice(0, 5).map((r) => ({
              id: r.entry.id,
              score: Number(r.score.toFixed(4)),
              breakdown: r.breakdown,
            })),
          },
          latencyMs: Date.now() - rankingStart,
        });
      } catch (traceError: any) {
        logger.warn(`⚠️ Could not write retrieval trace: ${traceError.message}`);
      }

      return { entries, retrievalEventId };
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

    workspacePath = resolveWorkspacePath(workspacePath);
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      const projects = projectRepo.getAll();
      const project = this.findProjectByResolvedPath(projects, workspacePath);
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
    const [taskScoped, projectScoped] = await Promise.all([
      this.searchEntries(
        workspacePath,
        taskId,
        { taskId, scopeType: 'task', successOnly: false, timeWindowDays: 90 }
      ),
      this.searchEntries(
        workspacePath,
        taskId,
        { scopeType: 'project', successOnly: false, timeWindowDays: 30 }
      ),
    ]);

    const allEntries = [...taskScoped, ...projectScoped];
    return Array.from(new Map(allEntries.map((e) => [e.id, e])).values()).slice(0, 20);
  }

  /**
   * Delete entry
   */
  async deleteEntry(workspacePath: string, entryId: string): Promise<void> {
    workspacePath = resolveWorkspacePath(workspacePath);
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
   * Update an existing entry (partial update).
   * If content is updated, embedding is regenerated (non-blocking).
   */
  async updateEntry(
    workspacePath: string,
    entryId: string,
    patch: {
      content?: Record<string, unknown>;
      metadata?: Record<string, unknown> | null;
      contentType?: KnowledgeBaseEntry['contentType'];
      successScore?: number;
    }
  ): Promise<KnowledgeBaseEntry | null> {
    workspacePath = resolveWorkspacePath(workspacePath);
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const updated = kbRepo.update(entryId, patch);
      if (!updated) return null;

      if (patch.content !== undefined) {
        try {
          const textToEmbed = typeof patch.content === 'string'
            ? patch.content
            : JSON.stringify(patch.content);
          const vector = await embeddingService.embed(textToEmbed);
          if (vector) kbRepo.upsertEmbedding(entryId, vector);
        } catch (embedError: unknown) {
          logger.warn(`⚠️ Could not regenerate embedding for KB entry ${entryId}: ${(embedError as Error).message}`);
        }
      }
      return updated;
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
    workspacePath = resolveWorkspacePath(workspacePath);
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const kbRepo = new KnowledgeBaseRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Get project to find project ID (path-resilient lookup)
      const projects = projectRepo.getAll();
      const project = this.findProjectByResolvedPath(projects, workspacePath);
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
    workspacePath = resolveWorkspacePath(workspacePath);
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
