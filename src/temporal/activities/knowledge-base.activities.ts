/**
 * Knowledge Base Activities
 * Temporal activities for knowledge base operations
 */

import { logger } from '../../utils/logger.js';
import { knowledgeBaseService } from '../../services/knowledge-base.service.js';
import { CreateKnowledgeBaseInput } from '../../database/repositories/knowledge-base.repository.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Add knowledge base entry
 */
export async function addKnowledgeEntryActivity(
  workspacePath: string,
  input: CreateKnowledgeBaseInput
): Promise<unknown> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await knowledgeBaseService.addEntry(actualWorkspacePath, input);
  } catch (error: unknown) {
    throw new Error(`Failed to add knowledge entry: ${(error as Error).message}`);
  }
}

/**
 * Get knowledge base entries for task
 */
export async function getKnowledgeEntriesForTaskActivity(
  workspacePath: string,
  taskId: string
): Promise<unknown[]> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await knowledgeBaseService.getEntriesByTask(actualWorkspacePath, taskId);
  } catch (error: unknown) {
    throw new Error(`Failed to get knowledge entries: ${(error as Error).message}`);
  }
}

/**
 * Get task context (relevant knowledge)
 */
export async function getTaskContextActivity(
  workspacePath: string,
  taskId: string
): Promise<unknown[]> {
  logger.info(`📚 [Activity] Loading knowledge base context`);
  logger.info(`   Task ID: ${taskId}`);
  logger.info(`   Status: LOADING_CONTEXT`);
  
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const context = await knowledgeBaseService.getTaskContext(actualWorkspacePath, taskId);
    
    logger.info(`✅ [Activity] Context loaded`);
    logger.info(`   Task ID: ${taskId}`);
    logger.info(`   Context entries: ${context.length}`);
    logger.info(`   Status: CONTEXT_LOADED`);
    
    return context;
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to load context`);
    logger.error(`   Task ID: ${taskId}`);
    logger.error(`   Error: ${(error as Error).message}`);
    logger.error(`   Status: CONTEXT_LOAD_FAILED`);
    throw new Error(`Failed to get task context: ${(error as Error).message}`);
  }
}

/**
 * Search knowledge base
 */
export async function searchKnowledgeActivity(
  workspacePath: string,
  query: string,
  contentType?: string
): Promise<unknown[]> {
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    return await knowledgeBaseService.searchEntries(actualWorkspacePath, query, contentType);
  } catch (error: unknown) {
    throw new Error(`Failed to search knowledge: ${(error as Error).message}`);
  }
}

/**
 * Semantic search knowledge base (vector similarity)
 */
export async function semanticSearchKnowledgeActivity(
  workspacePath: string,
  query: string,
  contentType?: string
): Promise<unknown[]> {
  logger.info(`🧠 [Activity] Semantic search knowledge base: "${query}"`);
  try {
    const actualWorkspacePath = mapWorkspacePath(workspacePath);
    const results = await knowledgeBaseService.semanticSearch(actualWorkspacePath, query, contentType);
    logger.info(`✅ [Activity] Semantic search found ${results.length} result(s)`);
    return results;
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Semantic search failed: ${(error as Error).message}`);
    throw new Error(`Failed semantic knowledge search: ${(error as Error).message}`);
  }
}
