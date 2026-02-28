/**
 * Builder Agent: builds prompts that tell the coding agent what to build/verify
 * without running commands themselves. Strategy-aware (Node/pnpm/yarn, Flutter, PHP, Make).
 */

import type { BuildStrategyInfo } from '../../activities/build.activities.js';

export interface BuilderAgentParams {
  /** From build-strategy (e.g. "pnpm (Node.js)", "Flutter (Dart)"). */
  projectType: string;
  /** Command the workflow will run for build (e.g. "pnpm run build"). */
  buildCommand: string;
  /** Command for tests, or null. */
  testCommand: string | null;
  /** Command for lint, or null. */
  lintCommand?: string | null;
  /** Monorepo: list of affected package names. */
  isMonorepo?: boolean;
  affectedPackages?: string[];
  /** Optional issue/task context to include. */
  issueContext?: string;
}

/**
 * Build a prompt for the Builder Agent: agent reviews/prepares code so that
 * the workflow's build/test will pass. Agent must NOT run build/test/lint themselves.
 */
export function buildBuilderAgentPrompt(params: BuilderAgentParams): string {
  const {
    projectType,
    buildCommand,
    testCommand,
    lintCommand,
    isMonorepo,
    affectedPackages,
    issueContext,
  } = params;

  const sections: string[] = [
    '## Build task',
    `**Project type:** ${projectType}`,
    '',
    '**You are working in a workspace. Do NOT run build, test, or lint commands yourself.**',
    'The workflow will run them after you finish. Your job is to ensure the code is correct so they pass.',
    '',
    '## Your job',
    '1. Review the code changes for correctness.',
    `2. Ensure the project will pass **\`${buildCommand}\`** (build).`,
  ];

  if (testCommand) {
    sections.push(`3. Ensure tests will pass: **\`${testCommand}\`**.`);
  }
  if (lintCommand) {
    sections.push(`4. Ensure lint will pass: **\`${lintCommand}\`**.`);
  }
  sections.push('5. Reply briefly with what you verified or changed.');

  if (isMonorepo && affectedPackages?.length) {
    sections.push(
      '',
      `**Affected packages:** ${affectedPackages.join(', ')}`,
      'Focus ONLY on these packages. Do not touch unrelated packages.'
    );
  }

  if (issueContext) {
    sections.push('', '## Issue context', issueContext);
  }

  const commandsList = [buildCommand, testCommand, lintCommand].filter(Boolean);
  sections.push(
    '',
    '⛔ **Strict rules:**',
    '- Edit ONLY files inside your current workspace directory.',
    '- Never use `cd` to navigate outside it.',
    `- Never run these commands yourself: ${commandsList.join(', ')}.`,
    '- The workflow runs them after you finish.'
  );

  return sections.join('\n');
}

/**
 * Build the fix-code prompt when build has already failed (strategy-aware).
 * Used by build-and-fix workflow and verify-fix loop.
 */
export function buildFixCodeAgentPrompt(
  buildErrorOutput: string,
  strategyInfo: BuildStrategyInfo | undefined,
  options?: { truncate?: (text: string, max: number) => string; maxErrorLen?: number }
): string {
  const truncate = options?.truncate ?? ((t: string, max: number) => (t.length <= max ? t : t.slice(0, max) + '\n...(truncated)'));
  const maxErrorLen = options?.maxErrorLen ?? 6000;

  const buildLabel = strategyInfo?.buildCommand
    ? `**${strategyInfo.buildCommand}** (${strategyInfo.promptLabel})`
    : '**build**';

  return [
    `The ${buildLabel} in this workspace has already been run and **failed**.`,
    'Your task: **fix the build** by editing the necessary files in this workspace.',
    'Do NOT only add a todo or describe the fix — actually edit the code so the build passes.',
    `Do NOT run ${strategyInfo?.buildCommand ?? 'the build'} yourself; the workflow will re-run it after you finish.`,
    '',
    '### Build failure output',
    '```',
    truncate(buildErrorOutput, maxErrorLen),
    '```',
    '',
    '### Instructions',
    '1. Identify the failing file(s) and the error (syntax, type, missing export, etc.).',
    '2. Apply the minimal code changes to fix the build.',
    '3. Reply briefly with what you changed (file names and a one-line summary).',
    '',
    '⛔ STRICT RULE: You MUST ONLY edit files inside your current workspace directory. NEVER navigate outside it with `cd`. NEVER use absolute paths pointing to a different directory. All file edits MUST stay within this workspace.',
  ].join('\n');
}
