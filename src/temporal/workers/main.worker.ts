/**
 * Temporal Worker
 * Main worker that runs workflows and activities
 */

import { logger } from '../../utils/logger.js';
import { NativeConnection, Worker } from '@temporalio/worker';
import { getTemporalConfig, getWorkerScalingConfig } from '../../config/temporal.config.js';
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
import * as decisionActivities from '../activities/decision.activities.js';
import * as taskIntelligenceActivities from '../activities/task-intelligence.activities.js';
import * as backlogProcessorActivities from '../activities/backlog-processor.activities.js';
import * as sessionActivities from '../activities/session.activities.js';
import * as planValidationActivities from '../activities/plan-validation.activities.js';
import * as createIssuesFromPlanActivities from '../activities/create-issues-from-plan.activities.js';
import * as prReviewActivities from '../activities/pr-review.activities.js';
import * as securityScanActivities from '../activities/security-scan.activities.js';
import * as validateImplementationActivities from '../activities/validate-implementation.activities.js';
import * as learningActivities from '../activities/learning.activities.js';
import * as kpiActivities from '../activities/kpi.activities.js';
import * as experienceActivities from '../activities/experience.activities.js';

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
import { securityScanWorkflow, secretsScanOnPushWorkflow } from '../workflows/security-scan.workflow.js';
import { dependencyAuditWorkflow } from '../workflows/dependency-audit.workflow.js';
import { containerScanWorkflow } from '../workflows/container-scan.workflow.js';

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
  } catch (error: unknown) {
    logger.warn(`⚠️ Embedding model pre-warm failed (non-fatal): ${(error as Error).message}`);
  }
}

async function run() {
  const config = getTemporalConfig();
  const scalingConfig = getWorkerScalingConfig();

  logger.info('🚀 Starting Temporal Worker');
  logger.info(`   Address: ${config.address}`);
  logger.info(`   Namespace: ${config.namespace}`);
  logger.info(`   Task Queue: ${config.taskQueue}`);
  logger.info(`   Identity: ${scalingConfig.identity}`);
  logger.info(`   Sticky Queue Timeout: ${scalingConfig.stickyQueueScheduleToStartTimeout}`);
  logger.info(`   Workflow Thread Pool: ${scalingConfig.workflowThreadPoolSize}`);
  logger.info(`   Max Concurrent Activities: ${scalingConfig.maxConcurrentActivityTaskExecutions}`);
  logger.info(`   Max Concurrent Workflow Tasks: ${scalingConfig.maxConcurrentWorkflowTaskExecutions}`);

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
    // Unique identity per worker instance — required for proper multi-worker scaling.
    // Without this, Temporal cannot distinguish replicas and may route all sticky
    // tasks to a single worker.
    identity: scalingConfig.identity,
    // Sticky queue timeout: controls how long Temporal waits for the cached worker
    // before falling back to any available worker. A short value (5s) ensures
    // activities and workflow tasks are distributed across all workers quickly.
    // Previously 30s — caused Worker 2+ to sit idle because the workflow stayed
    // pinned to Worker 1 for the entire execution duration.
    stickyQueueScheduleToStartTimeout: scalingConfig.stickyQueueScheduleToStartTimeout,
    // Number of V8 isolates for concurrent workflow task execution.
    // Previously 2 — too low for multi-worker setups.
    workflowThreadPoolSize: scalingConfig.workflowThreadPoolSize,
    // Max concurrent activity task executions per worker.
    // Prevents a single worker from monopolizing all activity slots.
    maxConcurrentActivityTaskExecutions: scalingConfig.maxConcurrentActivityTaskExecutions,
    // Max concurrent workflow task executions per worker.
    maxConcurrentWorkflowTaskExecutions: scalingConfig.maxConcurrentWorkflowTaskExecutions,
    activities: {
      // GitHub activities
      fetchProjectItems: githubActivities.fetchProjectItems,
      updateProjectItemField: githubActivities.updateProjectItemField,
      createIssueComment: githubActivities.createIssueComment,
      createIssueCommentActivity: githubActivities.createIssueCommentActivity,
      createIssueActivity: githubActivities.createIssueActivity,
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
      runPreReviewToolsActivity: prReviewActivities.runPreReviewToolsActivity,
      verifyPRReviewSubmissionActivity: prReviewActivities.verifyPRReviewSubmissionActivity,
      submitPRReviewActivity: prReviewActivities.submitPRReviewActivity,
      markCommandRunDoneActivity: prReviewActivities.markCommandRunDoneActivity,
      getPRDiffLineMapSerializableActivity: prReviewActivities.getPRDiffLineMapSerializableActivity,
      getPRDiffWithContextSerializableActivity: prReviewActivities.getPRDiffWithContextSerializableActivity,
      getPRReviewFeedbackActivity: prReviewActivities.getPRReviewFeedbackActivity,
      // Security scan activities
      runSemgrepActivity: securityScanActivities.runSemgrepActivity,
      runDependencyAuditActivity: securityScanActivities.runDependencyAuditActivity,
      runSecretsScanActivity: securityScanActivities.runSecretsScanActivity,
      runTrivyScanActivity: securityScanActivities.runTrivyScanActivity,
      // Agent activities
      spawnAgent: agentActivities.spawnAgentActivity,
      getAgentResponseActivity: agentActivities.getAgentResponseActivity,
      runVerifyViaAgentActivity: agentActivities.runVerifyViaAgentActivity,
      matchAgentToTaskActivity: agentActivities.matchAgentToTaskActivity,
      getAgentByTypeActivity: agentActivities.getAgentByTypeActivity,
      // Agent Workspace activities
      createAgentWorkspaceActivity: agentWorkspaceActivities.createAgentWorkspaceActivity,
      getAgentWorkspaceActivity: agentWorkspaceActivities.getAgentWorkspaceActivity,
      getOrCreateWorkspaceForIssueActivity: agentWorkspaceActivities.getOrCreateWorkspaceForIssueActivity,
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
      // Plan validation activities
      validatePlanActivity: planValidationActivities.validatePlanActivity,
      savePlanValidationPendingActivity: planValidationActivities.savePlanValidationPendingActivity,
      getOrSetPlanValidationResultActivity: planValidationActivities.getOrSetPlanValidationResultActivity,
      createIssuesFromPlanActivity: createIssuesFromPlanActivities.createIssuesFromPlanActivity,
      // Validate implementation activities
      runValidateImplementationActivity: validateImplementationActivities.runValidateImplementationActivity,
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
      getBuildStrategyInfoActivity: buildActivities.getBuildStrategyInfoActivity,
      getEffectiveWorkspacePathActivity: buildActivities.getEffectiveWorkspacePathActivity,
      getWorkspaceVerifyConfigActivity: buildActivities.getWorkspaceVerifyConfigActivity,
      runVerifyScriptActivity: buildActivities.runVerifyScriptActivity,
      getChangedFilesActivity: buildActivities.getChangedFilesActivity,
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
      // Decision activities
      evaluateDecisionActivity: decisionActivities.evaluateDecisionActivity,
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
      // KPI activities
      recordTaskOutcomeKpiActivity: kpiActivities.recordTaskOutcomeKpiActivity,
      recordSuggestionKpiActivity: kpiActivities.recordSuggestionKpiActivity,
      recordRuleEffectivenessKpiActivity: kpiActivities.recordRuleEffectivenessKpiActivity,
      recordSkillRoiKpiActivity: kpiActivities.recordSkillRoiKpiActivity,
      getKpiDashboardActivity: kpiActivities.getKpiDashboardActivity,
      snapshotKpiDashboardActivity: kpiActivities.snapshotKpiDashboardActivity,
      // Experience activities
      captureExperienceActivity: experienceActivities.captureExperienceActivity,
    },
  });

  logger.info(`✅ Worker created [${scalingConfig.identity}]`);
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
  logger.info('   - securityScanWorkflow');
  logger.info('   - dependencyAuditWorkflow');
  logger.info('   - containerScanWorkflow');
  logger.info('   - secretsScanOnPushWorkflow');
  logger.info('⚙️  Scaling config:');
  logger.info(`   - Identity: ${scalingConfig.identity}`);
  logger.info(`   - Sticky queue timeout: ${scalingConfig.stickyQueueScheduleToStartTimeout}`);
  logger.info(`   - Workflow thread pool: ${scalingConfig.workflowThreadPoolSize}`);
  logger.info(`   - Max concurrent activities: ${scalingConfig.maxConcurrentActivityTaskExecutions}`);
  logger.info(`   - Max concurrent workflow tasks: ${scalingConfig.maxConcurrentWorkflowTaskExecutions}`);
  logger.info('');
  logger.info(`⏳ Worker [${scalingConfig.identity}] waiting for work...`);

  // Run worker
  await worker.run();
}

run().catch((err) => {
  logger.error('❌ Worker failed:', err);
  process.exit(1);
});
