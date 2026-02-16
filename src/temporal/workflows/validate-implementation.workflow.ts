/**
 * Validate-Implementation Workflow
 * Runs agent to check if implementation (PR or branch context) covers issue requirements.
 * Persists result in CommandRun.resultJson for /fix-validate to consume.
 *
 * Implementation context (what we pass to the validation agent):
 * - **PR context:** When the command is run on a PR comment (isPR=true), context is the
 *   PR changed-files list: filename, +additions, -deletions per file (from getPRFilesSummaryActivity),
 *   plus total file count and line stats. We use the file list (not full diff) to keep prompt size bounded.
 * - **Issue only (no PR):** When run on an issue comment, there is no PR or branch data available;
 *   we set context to a message directing the user to run the command on a PR comment for validation.
 *   Branch-only context (e.g. issue branch without a PR) is not implemented; run on the PR once opened.
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as validateImplActivities from '../activities/validate-implementation.activities.js';
import type * as prReviewActivities from '../activities/pr-review.activities.js';

export interface ValidateImplementationWorkflowInput {
  repo: string;
  issueNumber: number;
  isPR: boolean;
  workspacePath: string;
  commandKey: string;
}

export interface ValidateImplementationWorkflowOutput {
  success: boolean;
  coverageReport: string;
  gapCount: number;
  error?: string;
}

const { getIssueDetailsForPromptActivity, getPRFilesSummaryActivity, createIssueCommentActivity } =
  proxyActivities<typeof githubActivities>({
    startToCloseTimeout: '5 minutes',
    retry: { maximumAttempts: 2, initialInterval: '10s' },
  });

const { runValidateImplementationActivity } = proxyActivities<typeof validateImplActivities>({
  startToCloseTimeout: '5 minutes',
  retry: { maximumAttempts: 2, initialInterval: '30s' },
});

const { markCommandRunDoneActivity } = proxyActivities<typeof prReviewActivities>({
  startToCloseTimeout: '2 minutes',
  retry: { maximumAttempts: 2 },
});

export async function validateImplementationWorkflow(
  input: ValidateImplementationWorkflowInput
): Promise<ValidateImplementationWorkflowOutput> {
  log.info('🔍 [Workflow] Validate implementation started', {
    repo: input.repo,
    issueNumber: input.issueNumber,
    isPR: input.isPR,
  });

  try {
    const details = await getIssueDetailsForPromptActivity(input.repo, input.issueNumber);
    /** PR context = file list + stats; issue-only = no implementation data (see file doc). */
    let implementationContext = '';

    if (input.isPR) {
      try {
        const summary = await getPRFilesSummaryActivity(input.repo, input.issueNumber);
        const fileLines =
          summary.files?.slice(0, 30).map((f) => `- ${f.filename} (+${f.additions} -${f.deletions})`).join('\n') ?? '';
        implementationContext = `PR #${input.issueNumber} changed files:\n${fileLines}\nTotal: ${summary.totalFiles} files, +${summary.totalAdditions} -${summary.totalDeletions}`;
      } catch (e) {
        implementationContext = `PR #${input.issueNumber} (could not load file list: ${(e as Error).message})`;
      }
    } else {
      implementationContext =
        'Issue only (no PR). Run this command on a PR comment to validate against the PR changed-files list.';
    }

    const output = await runValidateImplementationActivity({
      repo: input.repo,
      issueNumber: input.issueNumber,
      isPR: input.isPR,
      workspacePath: input.workspacePath,
      issueTitle: details.title ?? '',
      issueBody: details.body ?? '',
      implementationContext,
    });

    const storedResult = {
      kind: 'validate-implementation' as const,
      coverageReport: output.coverageReport,
      gaps: output.gaps,
      runAt: new Date().toISOString(),
    };

    await markCommandRunDoneActivity(input.workspacePath, input.commandKey, {
      url: null,
      json: storedResult,
    });

    const gapList =
      output.gaps.length > 0
        ? '\n\n**Gaps:**\n' + output.gaps.map((g) => `- ${g.description}${g.file ? ` (${g.file})` : ''}`).join('\n')
        : '';
    const comment = `✅ **/validate-implementation**\n\n${output.coverageReport}${gapList}\n\nRun \`@numrh-saas /fix-validate\` to fix the reported gaps.\n\n<!-- numrh-saas:command-run -->`;
    await createIssueCommentActivity(input.repo, input.issueNumber, comment);

    log.info('✅ [Workflow] Validate implementation completed', { gapCount: output.gaps.length });
    return {
      success: true,
      coverageReport: output.coverageReport,
      gapCount: output.gaps.length,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error('❌ [Workflow] Validate implementation failed', { error: errorMessage });

    try {
      await createIssueCommentActivity(
        input.repo,
        input.issueNumber,
        `❌ **/validate-implementation failed**\n\n${errorMessage}\n\n<!-- numrh-saas:command-run -->`
      );
    } catch {
      // ignore
    }
    try {
      await markCommandRunDoneActivity(input.workspacePath, input.commandKey, {
        url: null,
        json: { kind: 'validate-implementation', error: errorMessage },
      });
    } catch {
      // ignore
    }

    return {
      success: false,
      coverageReport: '',
      gapCount: 0,
      error: errorMessage,
    };
  }
}
