/**
 * Temporal Worker
 * Main worker that runs workflows and activities
 */

import { NativeConnection, Worker } from '@temporalio/worker';
import { getTemporalConfig } from '../../config/temporal.config';
import { fileURLToPath } from 'node:url';

// Import activities
import * as githubActivities from '../activities/github.activities';
import * as agentActivities from '../activities/agent.activities';
import * as agentWorkspaceActivities from '../activities/agent-workspace.activities';
import * as kbActivities from '../activities/knowledge-base.activities';
import * as validationActivities from '../activities/validation.activities';
import * as fileActivities from '../activities/file.activities';
import * as taskActivities from '../activities/task.activities';
import * as schedulerActivities from '../activities/scheduler.activities';
import * as errorTrackingActivities from '../activities/error-tracking.activities';
import * as contextPackActivities from '../activities/context-pack.activities';
import * as buildActivities from '../activities/build.activities';
import * as todoActivities from '../activities/todo.activities';
import * as todoVerificationActivities from '../activities/todo-verification.activities';
import * as mcpTodoSyncActivities from '../activities/mcp-todo-sync.activities';
import * as todoAdvancedActivities from '../activities/todo-advanced.activities';
import * as subagentActivities from '../activities/subagent.activities';
import * as skillActivities from '../activities/skill.activities';
import * as taskIntelligenceActivities from '../activities/task-intelligence.activities';

// Import workflows
import { taskLifecycleWorkflow } from '../workflows/task-lifecycle.workflow';
import { githubSyncWorkflow, githubSyncOnceWorkflow } from '../workflows/github-sync.workflow';
import { agentCoordinationWorkflow } from '../workflows/agent-coordination.workflow';
import { dependencyResolutionWorkflow } from '../workflows/dependency-resolution.workflow';
import { taskSchedulerWorkflow, scheduledTaskSchedulerWorkflow } from '../workflows/task-scheduler.workflow';
import { issueOpenedWorkflow } from '../workflows/issue-opened.workflow';
import { prCheckoutBuildWorkflow } from '../workflows/pr-checkout-build.workflow';
import { prReviewWorkflow } from '../workflows/pr-review.workflow';
import { subagentOrchestrationWorkflow } from '../workflows/subagent.workflow';

async function run() {
  const config = getTemporalConfig();

  console.log('🚀 Starting Temporal Worker');
  console.log(`   Address: ${config.address}`);
  console.log(`   Namespace: ${config.namespace}`);
  console.log(`   Task Queue: ${config.taskQueue}`);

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
      getProjectRepoActivity: githubActivities.getProjectRepoActivity,
      createPRCheckoutWorktreeActivity: githubActivities.createPRCheckoutWorktreeActivity,
      getPRDiffLineMapActivity: githubActivities.getPRDiffLineMapActivity,
      getPRFilesSummaryActivity: githubActivities.getPRFilesSummaryActivity,
      getPRDetailsActivity: githubActivities.getPRDetailsActivity,
      getPRDiffWithContextActivity: githubActivities.getPRDiffWithContextActivity,
      getIssueDetailsForPromptActivity: githubActivities.getIssueDetailsForPromptActivity,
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
      // File activities
      createWorkspaceSnapshot: fileActivities.createWorkspaceSnapshotActivity,
      verifyWorkspace: fileActivities.verifyWorkspaceActivity,
      cleanupWorkspaceSnapshot: fileActivities.cleanupWorkspaceSnapshotActivity,
      resolveSnapshotWorkspaceForIssueActivity: fileActivities.resolveSnapshotWorkspaceForIssueActivity,
      // Task activities
      updateTaskStateActivity: taskActivities.updateTaskStateActivity,
      assignTaskActivity: taskActivities.assignTaskActivity,
      getTaskActivity: taskActivities.getTaskActivity,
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
      // Todo activities
      createTodosFromPlanActivity: todoActivities.createTodosFromPlanActivity,
      getPendingTodosActivity: todoActivities.getPendingTodosActivity,
      getReadyTodosActivity: todoActivities.getReadyTodosActivity,
      updateTodoStatusActivity: todoActivities.updateTodoStatusActivity,
      checkTodosCompletionActivity: todoActivities.checkTodosCompletionActivity,
      checkTodoDependenciesActivity: todoActivities.checkTodoDependenciesActivity,
      getTodosByTaskActivity: todoActivities.getTodosByTaskActivity,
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
      // Task intelligence activities
      analyzeTaskActivity: taskIntelligenceActivities.analyzeTaskActivity,
      decomposeTaskActivity: taskIntelligenceActivities.decomposeTaskActivity,
      detectDependenciesActivity: taskIntelligenceActivities.detectDependenciesActivity,
    },
  });

  console.log('✅ Worker created');
  console.log('📋 Registered activities:');
  console.log('   - GitHub activities');
  console.log('   - Agent activities');
  console.log('   - Agent Workspace activities');
  console.log('   - Knowledge Base activities');
  console.log('   - Validation activities');
  console.log('   - File activities');
  console.log('   - Task activities');
  console.log('   - Scheduler activities');
  console.log('   - Error tracking activities');
  console.log('   - Todo activities');
  console.log('   - Todo verification activities');
  console.log('   - MCP todo sync activities');
  console.log('   - Advanced todo activities');
  console.log('   - Subagent activities');
  console.log('   - Skill activities');
  console.log('   - Task intelligence activities');
  console.log('📋 Registered workflows:');
  console.log('   - taskLifecycleWorkflow');
  console.log('   - githubSyncWorkflow');
  console.log('   - githubSyncOnceWorkflow');
  console.log('   - agentCoordinationWorkflow');
  console.log('   - dependencyResolutionWorkflow');
  console.log('   - taskSchedulerWorkflow');
  console.log('   - scheduledTaskSchedulerWorkflow');
  console.log('   - issueOpenedWorkflow');
  console.log('   - prCheckoutBuildWorkflow');
  console.log('   - prReviewWorkflow');
  console.log('   - subagentOrchestrationWorkflow');
  console.log('');
  console.log('⏳ Waiting for work...');

  // Run worker
  await worker.run();
}

run().catch((err) => {
  console.error('❌ Worker failed:', err);
  process.exit(1);
});
