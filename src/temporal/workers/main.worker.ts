/**
 * Temporal Worker
 * Main worker that runs workflows and activities
 */

import { logger } from '../../utils/logger.js';
import { NativeConnection, Worker } from '@temporalio/worker';
import { getTemporalConfig } from '../../config/temporal.config.js';
import { fileURLToPath } from 'node:url';

// Import activities
import * as githubActivities from '../activities/github.activities.js';
import * as agentActivities from '../activities/agent.activities.js';
import * as agentWorkspaceActivities from '../activities/agent-workspace.activities.js';
import * as kbActivities from '../activities/knowledge-base.activities.js';
import * as validationActivities from '../activities/validation.activities.js';
import * as fileActivities from '../activities/file.activities.js';
import * as taskActivities from '../activities/task.activities.js';
import * as schedulerActivities from '../activities/scheduler.activities.js';
import * as errorTrackingActivities from '../activities/error-tracking.activities.js';
import * as contextPackActivities from '../activities/context-pack.activities.js';
import * as buildActivities from '../activities/build.activities.js';
import * as todoActivities from '../activities/todo.activities.js';
import * as todoVerificationActivities from '../activities/todo-verification.activities.js';
import * as mcpTodoSyncActivities from '../activities/mcp-todo-sync.activities.js';
import * as todoAdvancedActivities from '../activities/todo-advanced.activities.js';
import * as subagentActivities from '../activities/subagent.activities.js';
import * as skillActivities from '../activities/skill.activities.js';
import * as taskIntelligenceActivities from '../activities/task-intelligence.activities.js';
import * as backlogProcessorActivities from '../activities/backlog-processor.activities.js';
import * as sessionActivities from '../activities/session.activities.js';
import * as prReviewActivities from '../activities/pr-review.activities.js';
import * as learningActivities from '../activities/learning.activities.js';

// Import workflows
import { taskLifecycleWorkflow } from '../workflows/task-lifecycle.workflow.js';
import { githubSyncWorkflow, githubSyncOnceWorkflow } from '../workflows/github-sync.workflow.js';
import { agentCoordinationWorkflow } from '../workflows/agent-coordination.workflow.js';
import { dependencyResolutionWorkflow } from '../workflows/dependency-resolution.workflow.js';
import { taskSchedulerWorkflow, scheduledTaskSchedulerWorkflow } from '../workflows/task-scheduler.workflow.js';
import { issueOpenedWorkflow } from '../workflows/issue-opened.workflow.js';
import { prCheckoutBuildWorkflow } from '../workflows/pr-checkout-build.workflow.js';
import { prReviewWorkflow } from '../workflows/pr-review.workflow.js';
import { prFixWorkflow } from '../workflows/pr-fix.workflow.js';
import { lintWorkflow } from '../workflows/lint.workflow.js';
import { subagentOrchestrationWorkflow } from '../workflows/subagent.workflow.js';
import { processBacklogWorkflow, continuousBacklogProcessor } from '../workflows/backlog-processor.workflow.js';
import { planningWorkflow } from '../workflows/planning.workflow.js';
import { buildAndFixWorkflow } from '../workflows/build-and-fix.workflow.js';
import { todoLoopWorkflow } from '../workflows/todo-loop.workflow.js';

async function prewarmEmbeddingModel(): Promise<void> {
  try {
    const { embeddingService } = await import('../../services/embedding.service.js');
    logger.info('🧠 Pre-warming embedding model...');
    const result = await embeddingService.embed('warmup');
    if (result) {
      logger.info('✅ Embedding model pre-warmed successfully');
    } else {
      logger.warn('⚠️ Embedding model not available (non-fatal)');
    }
  } catch (error: any) {
    logger.warn(`⚠️ Embedding model pre-warm failed (non-fatal): ${error.message}`);
  }
}

async function run() {
  const config = getTemporalConfig();

  logger.info('🚀 Starting Temporal Worker');
  logger.info(`   Address: ${config.address}`);
  logger.info(`   Namespace: ${config.namespace}`);
  logger.info(`   Task Queue: ${config.taskQueue}`);

  // Pre-warm embedding model in background (non-blocking)
  prewarmEmbeddingModel();

  // Connect to Temporal
  const connection = await NativeConnection.connect({
    address: config.address,
  });

  // Create worker
  // Note: For TypeScript, we need to use workflowPath pointing to the workflows directory
  // In production, workflows should be compiled and bundled
  const workflowsPath = fileURLToPath(new URL('../workflows', import.meta.url));
  const worker = await Worker.create({
    connection,
    namespace: config.namespace,
    taskQueue: config.taskQueue,
    workflowsPath,
    // Reduce "Workflow task not found when completing" by giving workflow tasks more time and CPU
    workflowThreadPoolSize: 2,
    stickyQueueScheduleToStartTimeout: '30s',
    activities: {
      // GitHub activities
      fetchProjectItems: githubActivities.fetchProjectItems,
      updateProjectItemField: githubActivities.updateProjectItemField,
      createIssueComment: githubActivities.createIssueComment,
      createIssueCommentActivity: githubActivities.createIssueCommentActivity,
      getIssueDetails: githubActivities.getIssueDetails,
      syncFromGitHub: githubActivities.syncFromGitHubActivity,
      getSyncState: githubActivities.getSyncStateActivity,
      createDraftPullRequestActivity: githubActivities.createDraftPullRequestActivity,
      getExistingPRForIssueActivity: githubActivities.getExistingPRForIssueActivity,
      getProjectRepoActivity: githubActivities.getProjectRepoActivity,
      getProjectByWorkspaceActivity: githubActivities.getProjectByWorkspaceActivity,
      createPRCheckoutWorktreeActivity: githubActivities.createPRCheckoutWorktreeActivity,
      getPRDiffLineMapActivity: githubActivities.getPRDiffLineMapActivity,
      getPRFilesSummaryActivity: githubActivities.getPRFilesSummaryActivity,
      getPRDetailsActivity: githubActivities.getPRDetailsActivity,
      getPRDiffWithContextActivity: githubActivities.getPRDiffWithContextActivity,
      getIssueDetailsForPromptActivity: githubActivities.getIssueDetailsForPromptActivity,
      commitAndPushTodoChangesActivity: githubActivities.commitAndPushTodoChangesActivity,
      // PR Fix in-place activities
      preparePRBranchInPlaceActivity: githubActivities.preparePRBranchInPlaceActivity,
      commitAndPushFixChangesActivity: githubActivities.commitAndPushFixChangesActivity,
      acquirePRFixLockActivity: githubActivities.acquirePRFixLockActivity,
      releasePRFixLockActivity: githubActivities.releasePRFixLockActivity,
      // PR Review activities
      runPRReviewWithAgentActivity: prReviewActivities.runPRReviewWithAgentActivity,
      verifyPRReviewSubmissionActivity: prReviewActivities.verifyPRReviewSubmissionActivity,
      submitPRReviewActivity: prReviewActivities.submitPRReviewActivity,
      markCommandRunDoneActivity: prReviewActivities.markCommandRunDoneActivity,
      getPRDiffLineMapSerializableActivity: prReviewActivities.getPRDiffLineMapSerializableActivity,
      getPRDiffWithContextSerializableActivity: prReviewActivities.getPRDiffWithContextSerializableActivity,
      getPRReviewFeedbackActivity: prReviewActivities.getPRReviewFeedbackActivity,
      // Agent activities
      spawnAgent: agentActivities.spawnAgentActivity,
      getAgentResponseActivity: agentActivities.getAgentResponseActivity,
      matchAgentToTaskActivity: agentActivities.matchAgentToTaskActivity,
      getAgentByTypeActivity: agentActivities.getAgentByTypeActivity,
      // Agent Workspace activities
      createAgentWorkspaceActivity: agentWorkspaceActivities.createAgentWorkspaceActivity,
      getAgentWorkspaceActivity: agentWorkspaceActivities.getAgentWorkspaceActivity,
      cleanupAgentWorkspaceActivity: agentWorkspaceActivities.cleanupAgentWorkspaceActivity,
      listAgentWorkspacesActivity: agentWorkspaceActivities.listAgentWorkspacesActivity,
      // Knowledge Base activities
      addKnowledgeEntryActivity: kbActivities.addKnowledgeEntryActivity,
      getKnowledgeEntriesForTask: kbActivities.getKnowledgeEntriesForTaskActivity,
      getTaskContextActivity: kbActivities.getTaskContextActivity,
      searchKnowledge: kbActivities.searchKnowledgeActivity,
      // Validation activities
      validateTask: validationActivities.validateTaskActivity,
      validateCode: validationActivities.validateCodeActivity,
      validateStateTransition: validationActivities.validateStateTransitionActivity,
      // File activities (names must match workflow proxy / export names)
      createWorkspaceSnapshotActivity: fileActivities.createWorkspaceSnapshotActivity,
      verifyWorkspaceActivity: fileActivities.verifyWorkspaceActivity,
      cleanupWorkspaceSnapshotActivity: fileActivities.cleanupWorkspaceSnapshotActivity,
      resolveSnapshotWorkspaceForIssueActivity: fileActivities.resolveSnapshotWorkspaceForIssueActivity,
      findExistingIssueWorktreeActivity: fileActivities.findExistingIssueWorktreeActivity,
      // Session activities
      getOrCreateSessionIdActivity: sessionActivities.getOrCreateSessionIdActivity,
      connectSessionToIssueActivity: sessionActivities.connectSessionToIssueActivity,
      // Task activities
      updateTaskStateActivity: taskActivities.updateTaskStateActivity,
      assignTaskActivity: taskActivities.assignTaskActivity,
      getTaskActivity: taskActivities.getTaskActivity,
      createTaskActivity: taskActivities.createTaskActivity,
      getReadyTasksActivity: taskActivities.getReadyTasksActivity,
      // Scheduler activities
      startAgentCoordinationWorkflowActivity: schedulerActivities.startAgentCoordinationWorkflowActivity,
      getRunningWorkflowsActivity: schedulerActivities.getRunningWorkflowsActivity,
      // Error tracking activities
      trackErrorActivity: errorTrackingActivities.trackErrorActivity,
      getPreventionContextActivity: errorTrackingActivities.getPreventionContextActivity,
      getAgentErrorsActivity: errorTrackingActivities.getAgentErrorsActivity,
      getErrorPatternsActivity: errorTrackingActivities.getErrorPatternsActivity,
      // Context pack activities
      buildContextPackActivity: contextPackActivities.buildContextPackActivity,
      // Build activities
      runBuildChecksActivity: buildActivities.runBuildChecksActivity,
      runTargetedBuildCheckActivity: buildActivities.runTargetedBuildCheckActivity,
      runSmartBuildCheckActivity: buildActivities.runSmartBuildCheckActivity,
      runLintActivity: buildActivities.runLintActivity,
      // Todo activities
      createTodosFromPlanActivity: todoActivities.createTodosFromPlanActivity,
      getPendingTodosActivity: todoActivities.getPendingTodosActivity,
      getReadyTodosActivity: todoActivities.getReadyTodosActivity,
      updateTodoStatusActivity: todoActivities.updateTodoStatusActivity,
      checkTodosCompletionActivity: todoActivities.checkTodosCompletionActivity,
      checkTodoDependenciesActivity: todoActivities.checkTodoDependenciesActivity,
      getTodosByTaskActivity: todoActivities.getTodosByTaskActivity,
      resetStaleTodosActivity: todoActivities.resetStaleTodosActivity,
      // Todo verification activities
      verifyTodoCompletionActivity: todoVerificationActivities.verifyTodoCompletionActivity,
      getTodoByIdActivity: todoVerificationActivities.getTodoByIdActivity,
      // MCP todo sync activities
      syncMCPTodoOperationActivity: mcpTodoSyncActivities.syncMCPTodoOperationActivity,
      getTodosForMCPActivity: mcpTodoSyncActivities.getTodosForMCPActivity,
      checkMCPUpdatesActivity: mcpTodoSyncActivities.checkMCPUpdatesActivity,
      // Advanced todo activities
      groupIndependentTodosActivity: todoAdvancedActivities.groupIndependentTodosActivity,
      canProcessTodosInParallelActivity: todoAdvancedActivities.canProcessTodosInParallelActivity,
      generateTodoVisualizationActivity: todoAdvancedActivities.generateTodoVisualizationActivity,
      createTodoDynamicallyActivity: todoAdvancedActivities.createTodoDynamicallyActivity,
      // Subagent activities
      createSubagentsActivity: subagentActivities.createSubagentsActivity,
      executeSubagentsActivity: subagentActivities.executeSubagentsActivity,
      collectSubagentResultsActivity: subagentActivities.collectSubagentResultsActivity,
      // Skill activities
      discoverSkillsActivity: skillActivities.discoverSkillsActivity,
      matchSkillsToTaskActivity: skillActivities.matchSkillsToTaskActivity,
      applySkillsToPromptActivity: skillActivities.applySkillsToPromptActivity,
      // Backlog processor activities
      processBacklogItem: backlogProcessorActivities.processBacklogItem,
      syncBacklogFromGitHub: backlogProcessorActivities.syncBacklogFromGitHub,
      updateIssueStatus: backlogProcessorActivities.updateIssueStatus,
      // Task intelligence activities
      analyzeTaskActivity: taskIntelligenceActivities.analyzeTaskActivity,
      decomposeTaskActivity: taskIntelligenceActivities.decomposeTaskActivity,
      detectDependenciesActivity: taskIntelligenceActivities.detectDependenciesActivity,
      // Learning loop activities
      recordCompletedTaskForLearningActivity: learningActivities.recordCompletedTaskForLearningActivity,
      recordSkillApplicationActivity: learningActivities.recordSkillApplicationActivity,
      recordSkillOutcomeActivity: learningActivities.recordSkillOutcomeActivity,
      recordReviewFeedbackActivity: learningActivities.recordReviewFeedbackActivity,
      recordReviewFeedbackBatchActivity: learningActivities.recordReviewFeedbackBatchActivity,
      recordBuildFailurePatternActivity: learningActivities.recordBuildFailurePatternActivity,
      captureTaskKnowledgeActivity: learningActivities.captureTaskKnowledgeActivity,
      getActiveAutoSkillsActivity: learningActivities.getActiveAutoSkillsActivity,
      getActiveAutoRulesActivity: learningActivities.getActiveAutoRulesActivity,
      getTaskPatternsActivity: learningActivities.getTaskPatternsActivity,
      getPatternStatsActivity: learningActivities.getPatternStatsActivity,
      buildLearnedContextActivity: learningActivities.buildLearnedContextActivity,
    },
  });

  logger.info('✅ Worker created');
  logger.info('📋 Registered activities:');
  logger.info('   - GitHub activities');
  logger.info('   - Agent activities');
  logger.info('   - Agent Workspace activities');
  logger.info('   - Knowledge Base activities');
  logger.info('   - Validation activities');
  logger.info('   - File activities');
  logger.info('   - Session activities');
  logger.info('   - Task activities');
  logger.info('   - Scheduler activities');
  logger.info('   - Error tracking activities');
  logger.info('   - Todo activities');
  logger.info('   - Todo verification activities');
  logger.info('   - MCP todo sync activities');
  logger.info('   - Advanced todo activities');
  logger.info('   - Subagent activities');
  logger.info('   - Skill activities');
  logger.info('   - Task intelligence activities');
  logger.info('   - Learning loop activities');
  logger.info('📋 Registered workflows:');
  logger.info('   - taskLifecycleWorkflow');
  logger.info('   - githubSyncWorkflow');
  logger.info('   - githubSyncOnceWorkflow');
  logger.info('   - agentCoordinationWorkflow');
  logger.info('   - dependencyResolutionWorkflow');
  logger.info('   - taskSchedulerWorkflow');
  logger.info('   - scheduledTaskSchedulerWorkflow');
  logger.info('   - issueOpenedWorkflow');
  logger.info('   - prCheckoutBuildWorkflow');
  logger.info('   - prReviewWorkflow');
  logger.info('   - prFixWorkflow');
  logger.info('   - lintWorkflow');
  logger.info('   - subagentOrchestrationWorkflow');
  logger.info('   - planningWorkflow');
  logger.info('   - buildAndFixWorkflow');
  logger.info('   - todoLoopWorkflow');
  logger.info('');
  logger.info('⏳ Waiting for work...');

  // Run worker
  await worker.run();
}

run().catch((err) => {
  logger.error('❌ Worker failed:', err);
  process.exit(1);
});
