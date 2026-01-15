/**
 * Knowledge Base Activities
 * Temporal activities for knowledge base operations
 */

import { knowledgeBaseService } from '../../services/knowledge-base.service';
import { CreateKnowledgeBaseInput } from '../../database/repositories/knowledge-base.repository';

/**
 * Add knowledge base entry
 */
export async function addKnowledgeEntryActivity(
  workspacePath: string,
  input: CreateKnowledgeBaseInput
): Promise<any> {
  try {
    return await knowledgeBaseService.addEntry(workspacePath, input);
  } catch (error: any) {
    throw new Error(`Failed to add knowledge entry: ${error.message}`);
  }
}

/**
 * Get knowledge base entries for task
 */
export async function getKnowledgeEntriesForTaskActivity(
  workspacePath: string,
  taskId: string
): Promise<any[]> {
  try {
    return await knowledgeBaseService.getEntriesByTask(workspacePath, taskId);
  } catch (error: any) {
    throw new Error(`Failed to get knowledge entries: ${error.message}`);
  }
}

/**
 * Get task context (relevant knowledge)
 */
export async function getTaskContextActivity(
  workspacePath: string,
  taskId: string
): Promise<any[]> {
  try {
    return await knowledgeBaseService.getTaskContext(workspacePath, taskId);
  } catch (error: any) {
    throw new Error(`Failed to get task context: ${error.message}`);
  }
}

/**
 * Search knowledge base
 */
export async function searchKnowledgeActivity(
  workspacePath: string,
  query: string,
  contentType?: string
): Promise<any[]> {
  try {
    return await knowledgeBaseService.searchEntries(workspacePath, query, contentType);
  } catch (error: any) {
    throw new Error(`Failed to search knowledge: ${error.message}`);
  }
}
