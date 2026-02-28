/**
 * Verify-Fix Loop: workflow-safe helper for agent-coordination.
 * Runs build + lint + tests; on failure sends combined errors to agent and re-runs (max attempts).
 * Optional strategyInfo makes the fix prompt name the actual build/test/lint commands.
 */

import { log } from '@temporalio/workflow';
import { truncateText } from './plan-helpers.js';
import type { BuildStrategyInfo } from '../../activities/build.activities.js';

export interface VerifyFixLoopParams {
  agentWorkspacePath: string;
  taskId: string;
  resumeSessionId?: string;
  maxAttempts?: number;
  /** When set, fix prompt names the actual build/test commands (e.g. "Do NOT run pnpm run build"). */
  strategyInfo?: BuildStrategyInfo | null;
  /** When set, build and lint run in this path (e.g. subdir with package.json) instead of agentWorkspacePath. */
  effectiveWorkspacePath?: string;
  /** When true, use agent to run build/lint/test (runVerifyViaAgentActivity) instead of static commands. */
  verifyViaAgent?: boolean;
  /** When set, run this script for verification instead of build+lint or agent. From .opencode/project.json verify.script. */
  verifyScript?: string | null;
  /** When no script and agent verify is used, this prompt is passed to the agent. From .opencode/project.json verify.agentPrompt. */
  verifyAgentPrompt?: string | null;
  /** Timeout for build step (ms). Overrides default when provided. */
  buildTimeoutMs?: number;
  /** Timeout for lint step (ms). Overrides default when provided. */
  lintTimeoutMs?: number;
  /** When set, fix prompt tells the agent to ONLY edit these files (and files referenced in errors). Do not modify other files. */
  changedFiles?: string[] | null;
}

export interface VerifyFixResult {
  allPassed: boolean;
  buildPassed: boolean;
  lintPassed: boolean;
  testsPassed: boolean;
  fixAttempts: number;
  fixedOnAttempt?: number;
  lastErrors?: string;
}

const DEFAULT_BUILD_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_LINT_TIMEOUT_MS = 5 * 60 * 1000;
const AGENT_FIX_TIMEOUT_MS = 10 * 60 * 1000;
const ERROR_TRUNCATE = 3000;

export type RunBuildChecksFn = (input: {
  workspacePath: string;
  mode: 'check' | 'tests-default' | 'tests-full';
  timeoutMs: number;
}) => Promise<{ ok: boolean; steps: Array<{ label: string; ok: boolean; stdout: string; stderr: string }> }>;

export type RunLintFn = (input: {
  workspacePath: string;
  timeoutMs: number;
}) => Promise<{ ok: boolean; stdout: string; stderr: string }>;

export type GetAgentResponseFn = (
  prompt: string,
  workspacePath: string,
  options: { resumeSessionId?: string; timeout?: number; modelStage?: string; taskId?: string }
) => Promise<{ text: string } | string>;

export type CommitAndPushFn = (
  workspacePath: string,
  commitMessage: string,
  taskId: string | undefined,
  githubIssueNumber?: number
) => Promise<{ committed: boolean; pushed: boolean; commitMessage?: string; branch?: string }>;

export type RunVerifyViaAgentFn = (input: {
  workspacePath: string;
  taskId?: string;
  timeoutMs?: number;
  maxAttempts?: number;
  resumeSessionId?: string;
  customPrompt?: string | null;
}) => Promise<{
  allPassed: boolean;
  buildPassed: boolean;
  lintPassed: boolean;
  testsPassed: boolean;
  fixAttempts: number;
  fixedOnAttempt?: number;
  lastErrors?: string;
  responseSummary?: string;
}>;

export type RunVerifyScriptFn = (input: {
  workspacePath: string;
  script: string;
  timeoutMs: number;
}) => Promise<{ ok: boolean; stdout: string; stderr: string }>;

export interface VerifyFixLoopActivities {
  runBuildChecksActivity: RunBuildChecksFn;
  runLintActivity: RunLintFn;
  getAgentResponseActivity: GetAgentResponseFn;
  commitAndPushTodoChangesActivity: CommitAndPushFn;
  /** Required when verifyViaAgent is true. */
  runVerifyViaAgentActivity?: RunVerifyViaAgentFn;
  /** Required when verifyScript is set. */
  runVerifyScriptActivity?: RunVerifyScriptFn;
}

export async function verifyAndFixLoop(
  params: VerifyFixLoopParams,
  activities: VerifyFixLoopActivities
): Promise<VerifyFixResult> {
  const maxAttempts = params.maxAttempts ?? 3;
  const {
    agentWorkspacePath,
    taskId,
    resumeSessionId,
    effectiveWorkspacePath,
    verifyViaAgent,
    verifyScript,
    verifyAgentPrompt,
  } = params;
  const buildLintPath = effectiveWorkspacePath ?? agentWorkspacePath;
  const buildTimeoutMs = params.buildTimeoutMs ?? DEFAULT_BUILD_TIMEOUT_MS;
  const lintTimeoutMs = params.lintTimeoutMs ?? DEFAULT_LINT_TIMEOUT_MS;
  const verifyScriptTimeoutMs = buildTimeoutMs + lintTimeoutMs;

  // 1. Script path: run verify script (with fix-and-retry on failure)
  if (
    typeof verifyScript === 'string' &&
    verifyScript.trim().length > 0 &&
    activities.runVerifyScriptActivity
  ) {
    log.info('Verify-fix loop: using verify script', { taskId, buildLintPath, script: verifyScript.trim() });
    let fixAttempts = 0;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const scriptResult = await activities.runVerifyScriptActivity({
        workspacePath: buildLintPath,
        script: verifyScript.trim(),
        timeoutMs: verifyScriptTimeoutMs,
      });
      if (scriptResult.ok) {
        log.info('Verify-fix loop: verify script passed', { taskId, attempt });
        return {
          allPassed: true,
          buildPassed: true,
          lintPassed: true,
          testsPassed: true,
          fixAttempts,
          fixedOnAttempt: attempt > 1 ? attempt : undefined,
        };
      }
      const lastErrors = [scriptResult.stdout, scriptResult.stderr].filter(Boolean).join('\n\n');
      if (attempt >= maxAttempts) {
        log.warn('Verify-fix loop: verify script failed, max attempts reached', { taskId, attempt });
        return {
          allPassed: false,
          buildPassed: false,
          lintPassed: false,
          testsPassed: false,
          fixAttempts: attempt,
          lastErrors: truncateText(lastErrors, ERROR_TRUNCATE),
        };
      }
      const onlyEditSection =
        params.changedFiles && params.changedFiles.length > 0
          ? [
              '',
              '### Only edit these files',
              params.changedFiles.map((f) => `- \`${f}\``).join('\n'),
              '',
              'Do NOT modify any other files. If the error points to a file not in this list, you may edit that file too; otherwise restrict changes to the list above.',
            ].join('\n')
          : '';
      const fixPrompt = [
        `Verification script failed (attempt ${attempt}/${maxAttempts}). Fix the issues below.`,
        'Apply minimal code changes. The workflow will re-run the verify script after you finish.',
        '',
        '### Output',
        '```',
        truncateText(lastErrors, ERROR_TRUNCATE),
        '```',
        onlyEditSection,
        '',
        'STRICT RULE: You MUST ONLY edit files inside your workspace. Never cd out of it.',
      ].join('\n');
      log.info('Verify-fix loop: sending fix prompt to agent after script failure', { taskId, attempt });
      try {
        await activities.getAgentResponseActivity(fixPrompt, agentWorkspacePath, {
          resumeSessionId,
          timeout: AGENT_FIX_TIMEOUT_MS,
          modelStage: 'coding',
          taskId,
        });
      } catch {
        // non-fatal
      }
      try {
        await activities.commitAndPushTodoChangesActivity(
          agentWorkspacePath,
          `chore: verify-fix attempt ${attempt} for task ${taskId}`,
          taskId,
          undefined
        );
      } catch {
        // non-fatal
      }
      fixAttempts++;
    }
    return {
      allPassed: false,
      buildPassed: false,
      lintPassed: false,
      testsPassed: false,
      fixAttempts: maxAttempts,
      lastErrors: 'Max attempts reached',
    };
  }

  // 2. Agent path: use runVerifyViaAgentActivity (with optional custom prompt)
  const useAgentVerify =
    verifyViaAgent === true || (typeof verifyAgentPrompt === 'string' && verifyAgentPrompt.trim().length > 0);
  if (useAgentVerify && activities.runVerifyViaAgentActivity) {
    log.info('Verify-fix loop: using agent verification', {
      taskId,
      buildLintPath,
      customPrompt: typeof verifyAgentPrompt === 'string' && verifyAgentPrompt.trim().length > 0,
    });
    const result = await activities.runVerifyViaAgentActivity({
      workspacePath: buildLintPath,
      taskId,
      timeoutMs: verifyScriptTimeoutMs,
      maxAttempts,
      resumeSessionId,
      customPrompt:
        typeof verifyAgentPrompt === 'string' && verifyAgentPrompt.trim().length > 0
          ? verifyAgentPrompt.trim()
          : undefined,
    });
    return {
      allPassed: result.allPassed,
      buildPassed: result.buildPassed,
      lintPassed: result.lintPassed,
      testsPassed: result.testsPassed,
      fixAttempts: result.fixAttempts,
      fixedOnAttempt: result.fixedOnAttempt,
      lastErrors: result.lastErrors,
    };
  }

  // 3. Static path: run build + lint, on failure send to agent and retry
  let fixAttempts = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    log.info('Verify-fix loop: running build and lint', {
      taskId,
      attempt,
      maxAttempts,
      buildLintPath: buildLintPath !== agentWorkspacePath ? buildLintPath : undefined,
    });

    const [buildResult, lintResult] = await Promise.all([
      activities.runBuildChecksActivity({
        workspacePath: buildLintPath,
        mode: 'tests-full',
        timeoutMs: buildTimeoutMs,
      }),
      activities.runLintActivity({
        workspacePath: buildLintPath,
        timeoutMs: lintTimeoutMs,
      }),
    ]);

    const buildStep = buildResult.steps.find((s) => s.label.includes('build') || s.label.includes('typecheck') || s.label.includes('type-check'));
    const testStep = buildResult.steps.find((s) => s.label.includes('test'));
    const buildPassed = buildStep ? buildStep.ok : true;
    const testsPassed = testStep ? testStep.ok : true;
    const lintPassed = lintResult.ok;
    const allPassed = buildPassed && testsPassed && lintPassed;

    if (allPassed) {
      log.info('Verify-fix loop: all checks passed', {
        taskId,
        attempt,
        fixAttempts,
      });
      return {
        allPassed: true,
        buildPassed,
        lintPassed,
        testsPassed,
        fixAttempts,
        fixedOnAttempt: attempt > 1 ? attempt : undefined,
      };
    }

    const errors: string[] = [];
    if (!buildPassed && buildStep) {
      const out = [buildStep.stdout, buildStep.stderr].filter(Boolean).join('\n\n');
      errors.push(`### Build Errors\n\`\`\`\n${truncateText(out, ERROR_TRUNCATE)}\n\`\`\``);
    }
    if (!testsPassed && testStep) {
      const out = [testStep.stdout, testStep.stderr].filter(Boolean).join('\n\n');
      errors.push(`### Test Failures\n\`\`\`\n${truncateText(out, ERROR_TRUNCATE)}\n\`\`\``);
    }
    if (!lintPassed) {
      const out = [lintResult.stdout, lintResult.stderr].filter(Boolean).join('\n\n');
      errors.push(`### Lint Errors\n\`\`\`\n${truncateText(out, ERROR_TRUNCATE)}\n\`\`\``);
    }

    const lastErrors = errors.join('\n\n');
    if (attempt >= maxAttempts) {
      log.warn('Verify-fix loop: max attempts reached, verification failed', {
        taskId,
        attempt,
        buildPassed,
        testsPassed,
        lintPassed,
      });
      return {
        allPassed: false,
        buildPassed,
        lintPassed,
        testsPassed,
        fixAttempts: attempt,
        lastErrors,
      };
    }

    const commandHint = params.strategyInfo
      ? `Do NOT run ${params.strategyInfo.buildCommand}${params.strategyInfo.testCommand ? `, ${params.strategyInfo.testCommand}` : ''}, or lint yourself — the workflow will re-run them.`
      : 'Do NOT run build/lint/test yourself — the workflow will re-run them.';
    const onlyEditSection =
      params.changedFiles && params.changedFiles.length > 0
        ? [
            '',
            '### Only edit these files',
            params.changedFiles.map((f) => `- \`${f}\``).join('\n'),
            '',
            'Do NOT modify any other files. If the error points to a file not in this list, you may edit that file too; otherwise restrict changes to the list above.',
          ].join('\n')
        : '';
    const fixPrompt = [
      `Verification failed (attempt ${attempt}/${maxAttempts}). Fix ALL errors below.`,
      `Apply minimal code changes. ${commandHint}`,
      '',
      ...errors,
      onlyEditSection,
      '',
      'STRICT RULE: You MUST ONLY edit files inside your workspace. Never cd out of it.',
    ].join('\n');

    log.info('Verify-fix loop: sending fix prompt to agent', { taskId, attempt });
    try {
      const agentResult = await activities.getAgentResponseActivity(
        fixPrompt,
        agentWorkspacePath,
        {
          resumeSessionId,
          timeout: AGENT_FIX_TIMEOUT_MS,
          modelStage: 'coding',
          taskId,
        }
      );
      const _response = typeof agentResult === 'string' ? agentResult : agentResult.text;
    } catch (agentErr: unknown) {
      log.warn('Verify-fix loop: agent fix call failed (non-fatal)', {
        taskId,
        attempt,
        error: (agentErr as Error)?.message,
      });
    }

    try {
      await activities.commitAndPushTodoChangesActivity(
        agentWorkspacePath,
        `chore: verify-fix attempt ${attempt} for task ${taskId}`,
        taskId,
        undefined
      );
    } catch (commitErr: unknown) {
      log.warn('Verify-fix loop: commit/push after fix failed (non-fatal)', {
        taskId,
        error: (commitErr as Error)?.message,
      });
    }

    fixAttempts++;
  }

  return {
    allPassed: false,
    buildPassed: false,
    lintPassed: false,
    testsPassed: false,
    fixAttempts: maxAttempts,
    lastErrors: 'Max attempts reached',
  };
}
