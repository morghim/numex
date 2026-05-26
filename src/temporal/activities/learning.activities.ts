/**
 * Learning Loop Activities
 * Temporal activities for task pattern detection, auto-skill generation,
 * effectiveness tracking, auto-rule generation, and knowledge capture.
 */

import { logger } from '../../utils/logger.js';
import {
  learningLoopService,
  RecordTaskInput,
  ReviewFeedbackInput,
  AutoSkill,
  AutoRule,
  TaskPattern,
  PatternStats,
} from '../../services/learning-loop.service.js';
import { mapWorkspacePath } from '../../utils/workspace-path.js';

/**
 * Record a completed task for pattern detection.
 * Auto-generates a skill when the pattern threshold is reached.
 */
export async function recordCompletedTaskForLearningActivity(
  workspacePath: string,
  task: RecordTaskInput
): Promise<{ patternDetected: boolean; skillGenerated: boolean }> {
  logger.info('📊 [Activity] Recording completed task for learning loop', {
    taskId: task.id,
    title: task.title,
  });
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    const result = await learningLoopService.recordCompletedTask(actualPath, task);
    logger.info('✅ [Activity] Task recorded for learning', {
      patternDetected: result.patternDetected,
      skillGenerated: result.skillGenerated,
    });
    return result;
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to record task for learning: ${(error as Error).message}`);
    throw new Error(`Failed to record task for learning: ${(error as Error).message}`);
  }
}

/**
 * Record that a skill was applied to a task.
 */
export async function recordSkillApplicationActivity(
  workspacePath: string,
  skillId: string,
  taskId: string
): Promise<void> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    await learningLoopService.recordSkillApplication(actualPath, skillId, taskId);
    logger.info(`✅ [Activity] Skill application recorded: ${skillId} -> ${taskId}`);
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to record skill application: ${(error as Error).message}`);
    throw new Error(`Failed to record skill application: ${(error as Error).message}`);
  }
}

/**
 * Record the outcome of a task where a skill was applied.
 */
export async function recordSkillOutcomeActivity(
  workspacePath: string,
  skillId: string,
  taskId: string,
  succeeded: boolean
): Promise<void> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    await learningLoopService.recordSkillOutcome(actualPath, skillId, taskId, succeeded);
    logger.info(`✅ [Activity] Skill outcome recorded: ${skillId} -> ${succeeded ? 'success' : 'failure'}`);
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to record skill outcome: ${(error as Error).message}`);
    throw new Error(`Failed to record skill outcome: ${(error as Error).message}`);
  }
}

/**
 * Record PR review feedback for auto-rule generation.
 */
export async function recordReviewFeedbackActivity(
  workspacePath: string,
  feedback: ReviewFeedbackInput
): Promise<{ ruleGenerated: boolean }> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    const result = await learningLoopService.recordReviewFeedback(actualPath, feedback);
    if (result.ruleGenerated) {
      logger.info(`📏 [Activity] Auto-rule generated from review feedback: ${feedback.issueType}`);
    }
    return result;
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to record review feedback: ${(error as Error).message}`);
    throw new Error(`Failed to record review feedback: ${(error as Error).message}`);
  }
}

/**
 * Record multiple PR review feedback items in a single batch transaction.
 * More efficient than calling recordReviewFeedbackActivity in a loop.
 */
export async function recordReviewFeedbackBatchActivity(
  workspacePath: string,
  feedbackItems: ReviewFeedbackInput[]
): Promise<{ rulesGenerated: number }> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    const result = await learningLoopService.recordReviewFeedbackBatch(actualPath, feedbackItems);
    logger.info(`📊 [Activity] Batch review feedback recorded: ${feedbackItems.length} items, ${result.rulesGenerated} rules generated`);
    return result;
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to record batch review feedback: ${(error as Error).message}`);
    throw new Error(`Failed to record batch review feedback: ${(error as Error).message}`);
  }
}

/**
 * Record a build failure pattern and its resolution.
 */
export async function recordBuildFailurePatternActivity(
  workspacePath: string,
  errorPattern: string,
  resolution: string,
  projectId: string
): Promise<{ ruleGenerated: boolean }> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    return await learningLoopService.recordBuildFailurePattern(actualPath, errorPattern, resolution, projectId);
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to record build failure pattern: ${(error as Error).message}`);
    throw new Error(`Failed to record build failure pattern: ${(error as Error).message}`);
  }
}

/**
 * Auto-capture knowledge from task completion.
 */
export async function captureTaskKnowledgeActivity(
  workspacePath: string,
  task: { id: string; title: string; projectId: string },
  agentResponse: string,
  filesChanged: string[]
): Promise<void> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    await learningLoopService.captureTaskKnowledge(actualPath, task, agentResponse, filesChanged);
    logger.info(`📝 [Activity] Task knowledge captured: ${task.title}`);
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to capture task knowledge: ${(error as Error).message}`);
    throw new Error(`Failed to capture task knowledge: ${(error as Error).message}`);
  }
}

/**
 * Get active auto-generated skills.
 */
export async function getActiveAutoSkillsActivity(
  workspacePath: string
): Promise<AutoSkill[]> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    return await learningLoopService.getActiveAutoSkills(actualPath);
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to get auto skills: ${(error as Error).message}`);
    throw new Error(`Failed to get auto skills: ${(error as Error).message}`);
  }
}

/**
 * Get active auto-generated rules.
 */
export async function getActiveAutoRulesActivity(
  workspacePath: string,
  projectId: string
): Promise<AutoRule[]> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    return await learningLoopService.getActiveAutoRules(actualPath, projectId);
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to get auto rules: ${(error as Error).message}`);
    throw new Error(`Failed to get auto rules: ${(error as Error).message}`);
  }
}

/**
 * Get task patterns.
 */
export async function getTaskPatternsActivity(
  workspacePath: string
): Promise<TaskPattern[]> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    return await learningLoopService.getTaskPatterns(actualPath);
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to get task patterns: ${(error as Error).message}`);
    throw new Error(`Failed to get task patterns: ${(error as Error).message}`);
  }
}

/**
 * Build prompt context from learned knowledge (auto-rules, auto-skills, KB entries).
 * Returns a formatted context block to inject into agent prompts.
 */
export async function buildLearnedContextActivity(
  workspacePath: string,
  projectId: string,
  taskTitle?: string,
  taskDescription?: string,
  options?: { taskId?: string; filePaths?: string[] }
): Promise<{ contextBlock: string; rulesIncluded: number; skillsIncluded: number; knowledgeIncluded: number }> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    const { buildPromptContext } = await import('../../utils/prompt-context-builder.js');
    const result = await buildPromptContext({
      workspacePath: actualPath,
      projectId,
      taskTitle,
      taskDescription,
      taskId: options?.taskId,
      filePaths: options?.filePaths,
    });
    logger.info(`📚 [Activity] Learned context built: ${result.rulesIncluded} rules, ${result.skillsIncluded} skills, ${result.knowledgeIncluded} KB entries`);
    return result;
  } catch (error: unknown) {
    logger.warn(`⚠️ [Activity] Failed to build learned context (non-fatal): ${(error as Error).message}`);
    return { contextBlock: '', rulesIncluded: 0, skillsIncluded: 0, knowledgeIncluded: 0 };
  }
}

/**
 * Get learning loop statistics.
 */
export async function getPatternStatsActivity(
  workspacePath: string
): Promise<PatternStats> {
  try {
    const actualPath = mapWorkspacePath(workspacePath);
    return await learningLoopService.getPatternStats(actualPath);
  } catch (error: unknown) {
    logger.error(`❌ [Activity] Failed to get pattern stats: ${(error as Error).message}`);
    throw new Error(`Failed to get pattern stats: ${(error as Error).message}`);
  }
}
