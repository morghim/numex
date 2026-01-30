/**
 * Task Intelligence Activities
 * Activities for task analysis and intelligence
 */

import { taskAnalysisService, TaskAnalysis } from '../../services/task-analysis.service.js';
import { Task } from '../../database/repositories/task.repository.js';
import { taskService } from '../../services/task.service.js';
import { logger } from '../../utils/logger.js';

export interface AnalyzeTaskInput {
  workspacePath: string;
  taskId: string;
}

export interface DecomposeTaskInput {
  workspacePath: string;
  taskId: string;
}

export interface DetectDependenciesInput {
  workspacePath: string;
  taskId: string;
}

/**
 * Analyze task complexity and provide recommendations
 */
export async function analyzeTaskActivity(
  input: AnalyzeTaskInput
): Promise<TaskAnalysis> {
  const { workspacePath, taskId } = input;
  const analysis = await taskService.analyzeTask(workspacePath, taskId);
  logger.info(`✅ Analyzed task ${taskId}: ${analysis.complexity.level} complexity`);
  return analysis;
}

/**
 * Decompose task into subtasks
 */
export async function decomposeTaskActivity(
  input: DecomposeTaskInput
): Promise<string[]> {
  const { workspacePath, taskId } = input;
  const task = await taskService.getTask(workspacePath, taskId);

  if (!task) {
    throw new Error(`Task ${taskId} not found`);
  }

  const subtasks = taskAnalysisService.decomposeTask(task);
  logger.info(`✅ Decomposed task ${taskId} into ${subtasks.length} subtask(s)`);
  return subtasks;
}

/**
 * Detect task dependencies
 */
export async function detectDependenciesActivity(
  input: DetectDependenciesInput
): Promise<Array<{ taskId: string; type: string; reason: string }>> {
  const { workspacePath, taskId } = input;
  const task = await taskService.getTask(workspacePath, taskId);

  if (!task) {
    throw new Error(`Task ${taskId} not found`);
  }

  // Get all tasks for dependency detection
  const dbManager = (await import('../../database/db.js')).createProjectDatabase(workspacePath);
  await dbManager.initialize();
  let dependencies;
  try {
    const taskRepo = new (await import('../../database/repositories/task.repository.js')).TaskRepository(dbManager);
    const allTasks = taskRepo.getByProject(task.projectId);
    dependencies = taskAnalysisService.detectDependencies(task, allTasks);
  } finally {
    dbManager.close();
  }

  logger.info(`✅ Detected ${dependencies.length} dependency/dependencies for task ${taskId}`);
  return dependencies;
}
