/**
 * Agent coordination: activity proxies and timeout constants (workflow-safe)
 */

import { proxyActivities } from '@temporalio/workflow';
import type * as taskActivities from '../../activities/task.activities.js';
import type * as agentWorkspaceActivities from '../../activities/agent-workspace.activities.js';
import type * as githubActivities from '../../activities/github.activities.js';
import type * as errorTrackingActivities from '../../activities/error-tracking.activities.js';
import type * as contextPackActivities from '../../activities/context-pack.activities.js';
import type * as todoActivities from '../../activities/todo.activities.js';
import type * as subagentActivities from '../../activities/subagent.activities.js';
import type * as skillActivities from '../../activities/skill.activities.js';
import type * as decisionActivities from '../../activities/decision.activities.js';
import type * as sessionActivities from '../../activities/session.activities.js';
import type * as learningActivities from '../../activities/learning.activities.js';
import type * as buildActivities from '../../activities/build.activities.js';
import type * as kpiActivities from '../../activities/kpi.activities.js';
import type * as experienceActivities from '../../activities/experience.activities.js';
import type * as agentActivities from '../../activities/agent.activities.js';
import { workflowOptions } from '../workflow-options.js';

export const DEFAULT_AGENT_ACTIVITY_TIMEOUT_MS = 90 * 60 * 1000; // 90 minutes
export const DEFAULT_AGENT_PROCESS_TIMEOUT_MS = 90 * 60 * 1000;  // 90 minutes

const taskProxies = proxyActivities<typeof taskActivities>({ ...workflowOptions.short1mNoRetry });
export const getTaskActivity = taskProxies.getTaskActivity;
export const assignTaskActivity = taskProxies.assignTaskActivity;
export const updateTaskStateActivity = taskProxies.updateTaskStateActivity;

const agentWorkspaceProxies = proxyActivities<typeof agentWorkspaceActivities>({ ...workflowOptions.long15mRetry1 });
export const createAgentWorkspaceActivity = agentWorkspaceProxies.createAgentWorkspaceActivity;
export const getAgentWorkspaceActivity = agentWorkspaceProxies.getAgentWorkspaceActivity;
export const getOrCreateWorkspaceForIssueActivity = agentWorkspaceProxies.getOrCreateWorkspaceForIssueActivity;

const githubProxies = proxyActivities<typeof githubActivities>({ ...workflowOptions.medium5mRetry2 });
export const createDraftPullRequestActivity = githubProxies.createDraftPullRequestActivity;
export const createIssueCommentActivity = githubProxies.createIssueCommentActivity;
export const getProjectRepoActivity = githubProxies.getProjectRepoActivity;
export const commitAndPushTodoChangesActivity = githubProxies.commitAndPushTodoChangesActivity;

const errorTrackingProxies = proxyActivities<typeof errorTrackingActivities>({ ...workflowOptions.short1mRetry2 });
export const trackErrorActivity = errorTrackingProxies.trackErrorActivity;

const contextPackProxies = proxyActivities<typeof contextPackActivities>({ ...workflowOptions.medium2mRetry2 });
export const buildContextPackActivity = contextPackProxies.buildContextPackActivity;

const todoProxies = proxyActivities<typeof todoActivities>({ ...workflowOptions.short1mRetry2 });
export const getPendingTodosActivity = todoProxies.getPendingTodosActivity;
export const checkTodosCompletionActivity = todoProxies.checkTodosCompletionActivity;
export const getTodosByTaskActivity = todoProxies.getTodosByTaskActivity;

const subagentProxies = proxyActivities<typeof subagentActivities>({ ...workflowOptions.medium2mRetry2 });
export const createSubagentsActivity = subagentProxies.createSubagentsActivity;

const skillProxies = proxyActivities<typeof skillActivities>({ ...workflowOptions.medium2mRetry2 });
export const matchSkillsToTaskActivity = skillProxies.matchSkillsToTaskActivity;
export const applySkillsToPromptActivity = skillProxies.applySkillsToPromptActivity;

const decisionProxies = proxyActivities<typeof decisionActivities>({ ...workflowOptions.medium2mRetry2 });
export const evaluateDecisionActivity = decisionProxies.evaluateDecisionActivity;

const sessionProxies = proxyActivities<typeof sessionActivities>({ ...workflowOptions.short1mRetry2 });
export const getOrCreateSessionIdActivity = sessionProxies.getOrCreateSessionIdActivity;
export const connectSessionToIssueActivity = sessionProxies.connectSessionToIssueActivity;

const learningProxies = proxyActivities<typeof learningActivities>({ ...workflowOptions.medium2mRetry1 });
export const recordCompletedTaskForLearningActivity = learningProxies.recordCompletedTaskForLearningActivity;
export const captureTaskKnowledgeActivity = learningProxies.captureTaskKnowledgeActivity;
export const buildLearnedContextActivity = learningProxies.buildLearnedContextActivity;

const buildProxies = proxyActivities<typeof buildActivities>({ ...workflowOptions.long12mRetry1 });
export const runBuildChecksActivity = buildProxies.runBuildChecksActivity;
export const runLintActivity = buildProxies.runLintActivity;
export const getBuildStrategyInfoActivity = buildProxies.getBuildStrategyInfoActivity;
export const getEffectiveWorkspacePathActivity = buildProxies.getEffectiveWorkspacePathActivity;
export const getWorkspaceVerifyConfigActivity = buildProxies.getWorkspaceVerifyConfigActivity;
export const runVerifyScriptActivity = buildProxies.runVerifyScriptActivity;
export const getChangedFilesActivity = buildProxies.getChangedFilesActivity;

const kpiProxies = proxyActivities<typeof kpiActivities>({ ...workflowOptions.short1mNoRetry });
export const recordTaskOutcomeKpiActivity = kpiProxies.recordTaskOutcomeKpiActivity;
export const recordSuggestionKpiActivity = kpiProxies.recordSuggestionKpiActivity;

const experienceProxies = proxyActivities<typeof experienceActivities>({ ...workflowOptions.medium2mRetry1 });
export const captureExperienceActivity = experienceProxies.captureExperienceActivity;

const agentMatchProxies = proxyActivities<typeof agentActivities>({ ...workflowOptions.medium2mRetry2 });
export const matchAgentToTaskActivity = agentMatchProxies.matchAgentToTaskActivity;
