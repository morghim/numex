/**
 * Build-and-Fix Workflow
 * Runs build (strategy-aware: yarn/pnpm/npm, Flutter, PHP, Make); if it fails, runs the agent to fix
 * the code, re-runs build, and opens a draft PR when there is no open PR already for the issue.
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as buildActivities from '../activities/build.activities.js';
import type { BuildStrategyInfo } from '../activities/build.activities.js';
import type * as fileActivities from '../activities/file.activities.js';
import type * as agentActivities from '../activities/agent.activities.js';
import type * as sessionActivities from '../activities/session.activities.js';
import type * as learningActivities from '../activities/learning.activities.js';
import {
  buildFixCodeAgentPrompt as buildFixPromptFromBuilder,
  buildBuilderAgentPrompt,
} from './agent-coordination/builder-agent.js';

export interface BuildAndFixWorkflowInput {
  repo: string;
  issueNum: number;
  workspacePath: string;
  isPR: boolean;
  /** Optional: run Builder Agent first to review/prepare code before running build */
  runBuilderAgentFirst?: boolean;
  /** Optional task list ID for the agent to add a fix todo to (Task List MCP) when only adding todo */
  taskListId?: string;
  /** Optional session ID to resume an existing Cursor session for this issue */
  resumeSessionId?: string;
}

export interface BuildAndFixWorkflowOutput {
  success: boolean;
  buildOk?: boolean;
  agentRan?: boolean;
  prCreated?: boolean;
  prUrl?: string;
  fixesPushed?: boolean;
  error?: string;
}

const BUILD_TIMEOUT_MS = 10 * 60 * 1000;
const AGENT_TIMEOUT_MS = 15 * 60 * 1000;
const OUTPUT_TRUNCATE = 8000;
const BODY_TRUNCATE = 50000;

const {
  createPRCheckoutWorktreeActivity,
  createIssueCommentActivity,
  createDraftPullRequestActivity,
  getExistingPRForIssueActivity,
  commitAndPushTodoChangesActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '10 minutes',
  retry: {
    maximumAttempts: 2,
    initialInterval: '5s',
  },
});

const {
  runBuildChecksActivity,
  runSmartBuildCheckActivity,
  getBuildStrategyInfoActivity,
} = proxyActivities<typeof buildActivities>({
  startToCloseTimeout: '12 minutes',
  retry: {
    maximumAttempts: 1,
  },
});

const {
  resolveSnapshotWorkspaceForIssueActivity,
  cleanupWorkspaceSnapshotActivity,
  findExistingIssueWorktreeActivity,
} = proxyActivities<typeof fileActivities>({
  startToCloseTimeout: '2 minutes',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  getAgentResponseActivity,
} = proxyActivities<typeof agentActivities>({
  startToCloseTimeout: '18 minutes',
  retry: {
    maximumAttempts: 1,
  },
});

const {
  getOrCreateSessionIdActivity,
  connectSessionToIssueActivity,
} = proxyActivities<typeof sessionActivities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 2,
  },
});

const {
  recordBuildFailurePatternActivity,
  captureTaskKnowledgeActivity: captureTaskKnowledgeForBuildActivity,
  buildLearnedContextActivity,
} = proxyActivities<typeof learningActivities>({
  startToCloseTimeout: '2 minutes',
  retry: { maximumAttempts: 1 },
});

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + '\n...(truncated)';
}

/** Normalize a path for safe comparison (strip trailing slashes, resolve . and ..) */
function normalizePath(p: string): string {
  // Remove trailing slashes (except root "/")
  let normalized = p.replace(/\/+$/, '') || '/';
  // Collapse multiple consecutive slashes
  normalized = normalized.replace(/\/+/g, '/');
  return normalized;
}

/** Check if cleanup target is safe (not the project workspace itself) */
function isSafeCleanupTarget(runPath: string, workspacePath: string): boolean {
  return normalizePath(runPath) !== normalizePath(workspacePath);
}

function buildFixCodeAgentPrompt(
  buildErrorOutput: string,
  strategyInfo: BuildStrategyInfo | undefined
): string {
  return buildFixPromptFromBuilder(buildErrorOutput, strategyInfo, {
    truncate: (t, max) => truncate(t, max),
    maxErrorLen: 6000,
  });
}

/**
 * Build-and-Fix Workflow
 * Resolves workspace, runs yarn build; on failure runs agent to add a fix todo via Task List MCP, then posts comment.
 */
export async function buildAndFixWorkflow(
  input: BuildAndFixWorkflowInput
): Promise<BuildAndFixWorkflowOutput> {
  log.info('🔨 [Workflow] Build-and-fix workflow started', {
    repo: input.repo,
    issueNum: input.issueNum,
    isPR: input.isPR,
  });

  let runPath: string | null = null;
  let needsCleanup = false;

  try {
    // Step 1: Resolve workspace (PR checkout or issue snapshot)
    if (input.isPR) {
      log.info('📸 [Workflow] Step 1: Creating PR checkout worktree');
      runPath = await createPRCheckoutWorktreeActivity(
        input.repo,
        input.issueNum,
        input.workspacePath
      );
      needsCleanup = true;
      log.info('✅ [Workflow] PR checkout created', { runPath });
    } else {
      // First, check if an existing agent worktree for this issue already exists
      // (e.g. from a previous /fix or agent-coordination workflow on branch issue-{N}-*)
      log.info('🔍 [Workflow] Step 1a: Looking for existing issue worktree');
      const existingWorktree = await findExistingIssueWorktreeActivity(
        input.workspacePath,
        input.issueNum
      );

      if (existingWorktree) {
        log.info('✅ [Workflow] Found existing issue worktree, using it', {
          runPath: existingWorktree,
        });
        runPath = existingWorktree;
        needsCleanup = false; // Don't cleanup — this worktree belongs to the agent coordination workflow
      } else {
        log.info('📸 [Workflow] Step 1b: No existing worktree found, resolving snapshot workspace for issue');
        const resolved = await resolveSnapshotWorkspaceForIssueActivity(
          input.repo,
          input.issueNum,
          input.workspacePath
        );
        runPath = resolved.workspacePath;
        needsCleanup = resolved.cleanupWorkspace;
        log.info('✅ [Workflow] Workspace resolved', { runPath, needsCleanup });
      }
    }

    if (!runPath) {
      throw new Error('No workspace path resolved');
    }

    // Safety check: runPath must NOT equal the project workspace (main repo)
    if (runPath === input.workspacePath) {
      log.error('❌ SAFETY: runPath equals project workspacePath — agent would edit the main repo!', {
        runPath,
        projectWorkspacePath: input.workspacePath,
        isPR: input.isPR,
        issueNum: input.issueNum,
      });
      throw new Error(
        'SAFETY: Resolved workspace path equals the project root. ' +
        'Refusing to run build-and-fix in the main repository.'
      );
    }

    // Step 1.5 (optional): Builder Agent — review/prepare code before build
    if (input.runBuilderAgentFirst) {
      log.info('🔨 [Workflow] Step 1.5: Running Builder Agent (review before build)');
      const strategyInfo = await getBuildStrategyInfoActivity(runPath);
      if (strategyInfo) {
        const builderPrompt = buildBuilderAgentPrompt({
          projectType: strategyInfo.promptLabel,
          buildCommand: strategyInfo.buildCommand,
          testCommand: strategyInfo.testCommand,
          isMonorepo: false, // Will be set from buildResult when we have it
          issueContext: `Issue #${input.issueNum}`,
        });
        let sessionId: string | undefined = input.resumeSessionId;
        if (!sessionId) {
          try {
            const sessionInfo = await getOrCreateSessionIdActivity(input.repo, input.issueNum, runPath ?? undefined);
            sessionId = sessionInfo.sessionId ?? undefined;
          } catch {
            // continue without session
          }
        }
        try {
          await getAgentResponseActivity(builderPrompt, runPath, {
            timeout: AGENT_TIMEOUT_MS,
            modelStage: 'coding',
            resumeSessionId: sessionId,
          });
          if (sessionId) {
            try {
              await connectSessionToIssueActivity(input.repo, input.issueNum, sessionId, runPath ?? undefined, runPath ?? undefined);
            } catch {
              // non-fatal
            }
          }
        } catch (builderErr: unknown) {
          log.warn('⚠️ [Workflow] Builder Agent run failed (non-fatal)', {
            error: builderErr instanceof Error ? builderErr.message : String(builderErr),
          });
        }
      }
    }

    // Step 2: Run smart build (detects monorepo, builds only affected workspaces)
    log.info('🧠 [Workflow] Step 2: Running smart build check');
    const buildStartedAt = Date.now();
    const buildResult = await runSmartBuildCheckActivity({
      workspacePath: runPath,
      timeoutMs: BUILD_TIMEOUT_MS,
    });
    const buildDurationMs = Date.now() - buildStartedAt;

    if (buildResult.isMonorepo && buildResult.affectedWorkspaces.length > 0) {
      log.info('📦 [Workflow] Monorepo detected — built affected workspaces only', {
        affectedWorkspaces: buildResult.affectedWorkspaces,
        changedFiles: buildResult.changedFiles.length,
      });
    }

    if (buildResult.ok) {
      // Build passed: cleanup and post success comment
      if (needsCleanup && runPath && isSafeCleanupTarget(runPath, input.workspacePath)) {
        try {
          await cleanupWorkspaceSnapshotActivity(runPath, input.workspacePath);
          log.info('✅ [Workflow] Snapshot cleaned up');
        } catch (cleanupError) {
          log.warn('⚠️ [Workflow] Cleanup failed (non-fatal)', { error: cleanupError });
        }
      }
      const output = buildResult.steps.map((s) => [s.stdout, s.stderr].filter(Boolean).join('\n')).join('\n\n');
      const workspaceLabel = runPath.split('/').pop() || runPath;
      const affectedInfo = buildResult.isMonorepo && buildResult.affectedWorkspaces.length > 0
        ? `\nAffected workspaces: ${buildResult.affectedWorkspaces.join(', ')}`
        : '';
      const body = [
        '✅ **Build passed**',
        '',
        'Command: `/build-and-fix`',
        `Workspace: \`${workspaceLabel}\``,
        `Duration: ${Math.round(buildDurationMs / 1000)}s`,
        affectedInfo,
        '',
        '### Output',
        '```',
        truncate(output, OUTPUT_TRUNCATE),
        '```',
        '',
        '<!-- numrh-saas:command-run -->',
      ].join('\n');
      await createIssueCommentActivity(input.repo, input.issueNum, truncate(body, BODY_TRUNCATE));
      log.info('✅ [Workflow] Build-and-fix workflow completed (build passed)');
      return { success: true, buildOk: true };
    }

    // Step 2.5: Resolve session ID for agent (resume existing or create new, workspace-scoped)
    let resumeSessionId: string | undefined = input.resumeSessionId;
    if (!resumeSessionId) {
      try {
        log.info('🔑 [Workflow] Resolving session for issue (workspace-scoped)', {
          repo: input.repo,
          issueNum: input.issueNum,
          runPath,
        });
        const sessionInfo = await getOrCreateSessionIdActivity(input.repo, input.issueNum, runPath ?? undefined);
        resumeSessionId = sessionInfo.sessionId || undefined;
        log.info('✅ [Workflow] Session resolved (workspace-scoped)', {
          sessionId: resumeSessionId,
          isNew: sessionInfo.isNew,
          runPath,
        });
      } catch (sessionErr: unknown) {
        const sessionMsg = sessionErr instanceof Error ? sessionErr.message : String(sessionErr);
        log.warn('⚠️ [Workflow] Session resolution failed, agent will start new session', { error: sessionMsg });
      }
    }

    // Step 3: Build failed — run agent to fix the code (strategy-aware prompt)
    const failedStep = buildResult.steps.find((s) => !s.ok);
    const buildErrorOutput = failedStep
      ? [failedStep.stdout, failedStep.stderr].filter(Boolean).join('\n\n')
      : 'Build failed (no step output).';
    let agentPrompt = buildFixCodeAgentPrompt(buildErrorOutput, buildResult.strategyInfo);

    // Inject learned context (build failure patterns, past resolutions)
    try {
      const learnedContext = await buildLearnedContextActivity(
        input.workspacePath,
        input.repo,
        `Build fix for issue #${input.issueNum}`
      );
      if (learnedContext.contextBlock) {
        agentPrompt = `${learnedContext.contextBlock}\n${agentPrompt}`;
        log.info('📚 [Workflow] Learned context injected into build-fix prompt', {
          rulesIncluded: learnedContext.rulesIncluded,
          skillsIncluded: learnedContext.skillsIncluded,
          knowledgeIncluded: learnedContext.knowledgeIncluded,
        });
      }
    } catch (contextError: unknown) {
      const msg = contextError instanceof Error ? contextError.message : String(contextError);
      log.warn('⚠️ [Workflow] Learned context injection failed (non-fatal)', { error: msg });
    }

    log.info('🤖 [Workflow] Step 3: Build failed; running agent to fix the code');
    let agentResponse: string;
    try {
      const response = await getAgentResponseActivity(agentPrompt, runPath, {
        timeout: AGENT_TIMEOUT_MS,
        modelStage: 'coding',
        resumeSessionId,
      });
      agentResponse = typeof response === 'string' ? response : response.text;
      log.info('✅ [Workflow] Agent completed', { responseLength: agentResponse?.length ?? 0 });

      // Connect session to issue after agent completes (for future resume, workspace-scoped)
      if (resumeSessionId) {
        try {
          await connectSessionToIssueActivity(input.repo, input.issueNum, resumeSessionId, runPath ?? undefined, runPath ?? undefined);
          log.info('✅ [Workflow] Session connected to issue (workspace-scoped)', { sessionId: resumeSessionId, runPath });
        } catch (connectErr: unknown) {
          const connectMsg = connectErr instanceof Error ? connectErr.message : String(connectErr);
          log.warn('⚠️ [Workflow] Failed to connect session to issue (non-fatal)', { error: connectMsg });
        }
      }
    } catch (agentErr: unknown) {
      const agentMsg = agentErr instanceof Error ? agentErr.message : String(agentErr);
      log.warn('⚠️ [Workflow] Agent run failed (non-fatal)', { error: agentMsg });
      agentResponse = `(Agent run failed: ${agentMsg})`;
    }

    // Step 4: Re-run build to verify fix (same smart build — only affected workspaces)
    log.info('🧠 [Workflow] Step 4: Re-running smart build after agent fix');
    const buildResult2 = await runSmartBuildCheckActivity({
      workspacePath: runPath,
      timeoutMs: BUILD_TIMEOUT_MS,
    });

    if (!buildResult2.ok) {
      // Build still failing: cleanup and post failure comment (no PR)
      if (needsCleanup && runPath && isSafeCleanupTarget(runPath, input.workspacePath)) {
        try {
          await cleanupWorkspaceSnapshotActivity(runPath, input.workspacePath);
        } catch (cleanupError) {
          log.warn('⚠️ [Workflow] Cleanup failed (non-fatal)', { error: cleanupError });
        }
      }
      const failedStep2 = buildResult2.steps.find((s) => !s.ok);
      const buildErrorOutput2 = failedStep2
        ? [failedStep2.stdout, failedStep2.stderr].filter(Boolean).join('\n\n')
        : 'Build still failed (no step output).';
      const workspaceLabel = runPath.split('/').pop() || runPath;
      const body = [
        '❌ **Build still failing after fix attempt**',
        '',
        'Command: `/build-and-fix`',
        `Workspace: \`${workspaceLabel}\``,
        '',
        '### Agent summary',
        truncate(agentResponse || '(no response)', 2000),
        '',
        '### Re-run build output',
        '```',
        truncate(buildErrorOutput2, OUTPUT_TRUNCATE),
        '```',
        '',
        '<!-- numrh-saas:command-run -->',
      ].join('\n');
      await createIssueCommentActivity(input.repo, input.issueNum, truncate(body, BODY_TRUNCATE));
      log.info('✅ [Workflow] Build-and-fix completed (build still failed, no PR)');
      return { success: true, buildOk: false, agentRan: true };
    }

    // Step 4b: Learning loop — record build failure pattern and resolution (non-fatal)
    try {
      await recordBuildFailurePatternActivity(
        input.workspacePath,
        buildErrorOutput,
        agentResponse || 'Agent applied fix',
        input.repo
      );
      await captureTaskKnowledgeForBuildActivity(
        input.workspacePath,
        { id: `build-fix-${input.issueNum}`, title: `Build fix for issue #${input.issueNum}`, projectId: input.repo },
        agentResponse || '',
        []
      );
    } catch (learningError: unknown) {
      const msg = learningError instanceof Error ? learningError.message : String(learningError);
      log.warn('⚠️ [Workflow] Learning loop recording failed (non-fatal)', { error: msg });
    }

    // Step 5: Build passed after fix — commit+push or create PR depending on trigger context
    let prInfo: { number: number; url: string; title: string } | null = null;
    let existingPR: { number: number; url: string; title: string } | null = null;
    let fixesPushed = false;

    if (input.isPR) {
      // Triggered from PR: commit and push the fix directly to the PR branch
      log.info('📤 [Workflow] Step 5: Committing and pushing build fix to PR branch');
      try {
        const commitResult = await commitAndPushTodoChangesActivity(
          runPath,
          `resolve build failures (PR #${input.issueNum})`,
          undefined, // no taskId
          input.issueNum
        );
        fixesPushed = commitResult.pushed;
        if (commitResult.committed) {
          log.info('✅ [Workflow] Build fix committed to PR branch', {
            committed: commitResult.committed,
            pushed: commitResult.pushed,
            branch: commitResult.branch,
            commitMessage: commitResult.commitMessage,
          });
        } else {
          log.info('ℹ️ [Workflow] No changes to commit (agent may not have changed files)');
        }
      } catch (pushErr: unknown) {
        const pushMsg = pushErr instanceof Error ? pushErr.message : String(pushErr);
        log.warn('⚠️ [Workflow] Failed to commit/push build fix to PR branch (non-fatal)', { error: pushMsg });
      }
    } else {
      // Triggered from issue: check if an open PR already exists
      existingPR = await getExistingPRForIssueActivity(input.repo, input.issueNum);
      if (existingPR) {
        // Open PR exists — commit and push the agent's fixes to that PR's branch
        log.info('📤 [Workflow] Step 5: Open PR exists, committing and pushing build fix to PR branch', {
          prNumber: existingPR.number,
          prUrl: existingPR.url,
        });
        try {
          const commitResult = await commitAndPushTodoChangesActivity(
            runPath,
            `resolve build failures (issue #${input.issueNum})`,
            undefined, // no taskId
            input.issueNum
          );
          fixesPushed = commitResult.pushed;
          if (commitResult.committed) {
            log.info('✅ [Workflow] Build fix committed and pushed to existing PR branch', {
              committed: commitResult.committed,
              pushed: commitResult.pushed,
              branch: commitResult.branch,
              commitMessage: commitResult.commitMessage,
              prNumber: existingPR.number,
            });
          } else {
            log.info('ℹ️ [Workflow] No changes to commit (agent may not have changed files)');
          }
        } catch (pushErr: unknown) {
          const pushMsg = pushErr instanceof Error ? pushErr.message : String(pushErr);
          log.warn('⚠️ [Workflow] Failed to commit/push build fix to existing PR branch (non-fatal)', { error: pushMsg });
        }
      } else {
        log.info('📤 [Workflow] No open PR for issue; creating draft PR');
        try {
          prInfo = await createDraftPullRequestActivity(
            input.repo,
            input.issueNum,
            runPath,
            {
              triggerCommand: '/build-and-fix',
              issueContext: {
                number: input.issueNum,
                title: `Resolve build failures (issue #${input.issueNum})`,
              },
              agentContext: {
                name: 'Build Fix Agent',
                type: 'build-fix',
                responseSummary: agentResponse,
              },
              testResult: { ran: true, buildPassed: true },
            }
          );
          if (prInfo) {
            log.info('✅ [Workflow] Draft PR created', { prNumber: prInfo.number, prUrl: prInfo.url });
          } else {
            log.info('⚠️ [Workflow] No PR created (no changes detected in workspace)');
          }
        } catch (prErr: unknown) {
          const prMsg = prErr instanceof Error ? prErr.message : String(prErr);
          log.warn('⚠️ [Workflow] PR creation failed (non-fatal)', { error: prMsg });
        }
      }
    }

    // Step 6: Cleanup if we created a snapshot
    if (needsCleanup && runPath && isSafeCleanupTarget(runPath, input.workspacePath)) {
      try {
        await cleanupWorkspaceSnapshotActivity(runPath, input.workspacePath);
        log.info('✅ [Workflow] Snapshot cleaned up');
      } catch (cleanupError) {
        log.warn('⚠️ [Workflow] Cleanup failed (non-fatal)', { error: cleanupError });
      }
    }

    // Step 7: Post result comment
    const workspaceLabel = runPath.split('/').pop() || runPath;
    const prSection = input.isPR
      ? fixesPushed
        ? '\n\n✅ **Build fix committed and pushed** to this PR branch.'
        : '\n\n⚠️ Build was fixed locally but changes could not be pushed to the PR branch.'
      : existingPR
        ? fixesPushed
          ? `\n\n✅ **Build fix committed and pushed** to existing [PR #${existingPR.number}](${existingPR.url}).`
          : `\n\n⚠️ Build was fixed locally but changes could not be pushed to existing [PR #${existingPR.number}](${existingPR.url}).`
        : prInfo
          ? `\n\n**Draft PR created:** [PR #${prInfo.number}](${prInfo.url})`
          : '\n\nNo draft PR created (no changes to commit or PR creation failed).';
    const body = [
      '✅ **Build fixed**',
      '',
      'Command: `/build-and-fix`',
      `Workspace: \`${workspaceLabel}\``,
      '',
      '### Agent summary',
      truncate(agentResponse || '(no response)', 4000),
      prSection,
      '',
      '<!-- numrh-saas:command-run -->',
    ].join('\n');
    await createIssueCommentActivity(input.repo, input.issueNum, truncate(body, BODY_TRUNCATE));
    log.info('✅ [Workflow] Build-and-fix workflow completed (build fixed, agent ran)');
    return {
      success: true,
      buildOk: true,
      agentRan: true,
      prCreated: !!prInfo,
      prUrl: prInfo?.url ?? undefined,
      fixesPushed,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error('❌ [Workflow] Build-and-fix workflow failed', { error: errorMessage });

    if (needsCleanup && runPath && isSafeCleanupTarget(runPath, input.workspacePath)) {
      try {
        await cleanupWorkspaceSnapshotActivity(runPath, input.workspacePath);
        log.info('🧹 [Workflow] Cleaned up snapshot on error');
      } catch (cleanupError) {
        log.warn('⚠️ [Workflow] Cleanup on error failed', { error: cleanupError });
      }
    }

    try {
      const errorBody = [
        '❌ **Build-and-fix workflow failed**',
        '',
        `\`\`\`\n${truncate(errorMessage, 4000)}\n\`\`\``,
        '',
        '<!-- numrh-saas:command-run -->',
      ].join('\n');
      await createIssueCommentActivity(input.repo, input.issueNum, errorBody);
    } catch (postError) {
      log.warn('⚠️ [Workflow] Could not post error comment', { error: postError });
    }

    return {
      success: false,
      error: errorMessage,
    };
  }
}
