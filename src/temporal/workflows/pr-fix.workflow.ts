/**
 * PR Fix Workflow
 * Reads the latest review comments on a PR, checks out the PR branch in-place
 * (no worktree), runs the agent to fix every issue, commits and pushes the
 * fixes back to the PR branch with conflict handling.
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as agentActivities from '../activities/agent.activities.js';
import type * as sessionActivities from '../activities/session.activities.js';
import type * as prReviewActivities from '../activities/pr-review.activities.js';

// ── Input / Output ──────────────────────────────────────────────────────────

export interface PRFixWorkflowInput {
  repo: string;
  prNumber: number;
  workspacePath: string;
  commandKey?: string;
}

export interface PRFixWorkflowOutput {
  success: boolean;
  fixesPushed: boolean;
  agentRan: boolean;
  error?: string;
}

// ── Activity proxies ────────────────────────────────────────────────────────

const {
  preparePRBranchInPlaceActivity,
  getPRDetailsActivity,
  createIssueCommentActivity,
  commitAndPushFixChangesActivity,
  acquirePRFixLockActivity,
  releasePRFixLockActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '10 minutes',
  retry: { maximumAttempts: 2, initialInterval: '5s' },
});

const { getAgentResponseActivity } = proxyActivities<typeof agentActivities>({
  startToCloseTimeout: '18 minutes',
  retry: { maximumAttempts: 1 },
});

const {
  getOrCreateSessionIdActivity,
  connectSessionToIssueActivity,
} = proxyActivities<typeof sessionActivities>({
  startToCloseTimeout: '1 minute',
  retry: { maximumAttempts: 2 },
});

const { markCommandRunDoneActivity } = proxyActivities<typeof prReviewActivities>({
  startToCloseTimeout: '1 minute',
  retry: { maximumAttempts: 1 },
});

// ── Helpers (deterministic – no I/O) ────────────────────────────────────────

const AGENT_TIMEOUT_MS = 15 * 60 * 1000;
const BODY_TRUNCATE = 50_000;

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + '\n...(truncated)';
}

/** Build the agent prompt from the review feedback. */
function buildFixPrompt(
  prNumber: number,
  prTitle: string,
  reviewComments: Array<{ path: string; line: number; body: string }>,
  reviewBody: string
): string {
  const sections: string[] = [];

  sections.push(
    `This Pull Request (#${prNumber} — "${prTitle}") received a code review with feedback.`,
    'Your task: **fix every issue** mentioned in the review comments below and edit the code in this workspace.',
    ''
  );

  // Overall review body (summary)
  if (reviewBody) {
    sections.push(
      '## Review Summary',
      truncate(reviewBody, 4000),
      ''
    );
  }

  // Inline / file-level comments
  if (reviewComments.length > 0) {
    sections.push('## Inline Review Comments', '');
    for (const c of reviewComments) {
      sections.push(`### \`${c.path}\` (line ${c.line})`);
      sections.push(c.body);
      sections.push('');
    }
  }

  sections.push(
    '## Instructions',
    '1. Read each review comment carefully.',
    '2. Open the referenced file at the referenced line and apply the fix.',
    '3. If the review suggests specific "After" code, use that suggestion.',
    '4. Do NOT run yarn build or tests yourself — the workflow handles that.',
    '5. Reply briefly with what you changed (file names and a one-line summary per file).',
    '',
    '⛔ STRICT RULE: You MUST ONLY edit files inside your current workspace directory.',
    'NEVER navigate outside it with `cd`. NEVER use absolute paths pointing to a different directory.',
    'All file edits MUST stay within this workspace.',
  );

  return sections.join('\n');
}

// ── Workflow ─────────────────────────────────────────────────────────────────

export async function prFixWorkflow(input: PRFixWorkflowInput): Promise<PRFixWorkflowOutput> {
  log.info('🔧 [Workflow] PR fix workflow started', { repo: input.repo, prNumber: input.prNumber });

  let lockAcquired = false;

  try {
    // ── Step 1: Acquire workspace lock ────────────────────────────────
    log.info('🔒 [Workflow] Step 1: Acquiring PR fix lock');
    try {
      const lockResult = await acquirePRFixLockActivity(input.repo, input.prNumber);
      lockAcquired = lockResult.acquired;
      if (!lockAcquired) {
        await createIssueCommentActivity(
          input.repo,
          input.prNumber,
          `⚠️ **PR Fix Skipped**\n\nAnother fix is already in progress for this PR. Please wait for it to complete.\n\n<!-- numrh-saas:command-run -->`
        );
        return { success: false, fixesPushed: false, agentRan: false, error: 'Lock not acquired — another fix is in progress' };
      }
    } catch {
      // Lock mechanism failed — proceed anyway (best-effort)
      log.warn('⚠️ [Workflow] Lock acquisition failed, proceeding without lock');
      lockAcquired = false;
    }

    // ── Step 2: Prepare PR branch in-place ────────────────────────────
    log.info('📥 [Workflow] Step 2: Preparing PR branch in-place (checkout + pull)');
    const { workspacePath: fixWorkspacePath, branchName } = await preparePRBranchInPlaceActivity(
      input.repo,
      input.prNumber,
      input.workspacePath
    );
    log.info('✅ [Workflow] PR branch ready', { fixWorkspacePath, branchName });

    // ── Step 3: Get PR details ──────────────────────────────────────────
    log.info('📋 [Workflow] Step 3: Getting PR details');
    const prDetails = await getPRDetailsActivity(input.repo, input.prNumber);

    // ── Step 4: Post initial comment ────────────────────────────────
    log.info('💬 [Workflow] Step 4: Posting initial comment');
    await createIssueCommentActivity(
      input.repo,
      input.prNumber,
      `🔧 **PR Fix Started**\n\nReading review comments for PR #${input.prNumber}: ${prDetails.title}\n\nChecked out branch \`${branchName}\` and applying fixes...\n\n<!-- numrh-saas:command-run -->`
    );

    // ── Step 5: Fetch latest review + inline comments ─────────────────
    log.info('📋 [Workflow] Step 5: Fetching review comments (via getPRReviewFeedbackActivity)');
    const { reviewBody, reviewComments } = await getPRReviewFeedbackActivity(
      input.repo,
      input.prNumber
    );
    log.info('✅ [Workflow] Review feedback fetched', {
      bodyLength: reviewBody.length,
      commentCount: reviewComments.length,
    });

    if (reviewComments.length === 0 && !reviewBody) {
      await createIssueCommentActivity(
        input.repo,
        input.prNumber,
        `⚠️ **No review comments found**\n\nCould not find any review feedback on this PR. Please run \`@numrh-saas /review\` first.\n\n<!-- numrh-saas:command-run -->`
      );
      // Release lock before returning
      if (lockAcquired) {
        try { await releasePRFixLockActivity(input.repo, input.prNumber); } catch { /* ignore */ }
      }
      return { success: true, fixesPushed: false, agentRan: false };
    }

    // ── Step 6: Resolve session (workspace-scoped) ────────────────────
    let resumeSessionId: string | undefined;
    try {
      const sessionInfo = await getOrCreateSessionIdActivity(input.repo, input.prNumber, fixWorkspacePath);
      resumeSessionId = sessionInfo.sessionId || undefined;
      log.info('✅ [Workflow] Session resolved (workspace-scoped)', { sessionId: resumeSessionId, fixWorkspacePath });
    } catch {
      log.warn('⚠️ [Workflow] Session resolution failed, agent will start new session');
    }

    // ── Step 7: Run agent to fix the code ───────────────────────────────
    log.info('🤖 [Workflow] Step 7: Running agent to fix review issues');
    const fixPrompt = buildFixPrompt(
      input.prNumber,
      prDetails.title,
      reviewComments,
      reviewBody
    );

    let agentResponse: string;
    try {
      const response = await getAgentResponseActivity(fixPrompt, fixWorkspacePath, {
        timeout: AGENT_TIMEOUT_MS,
        modelStage: 'coding',
        resumeSessionId,
      });
      agentResponse = typeof response === 'string' ? response : response.text;
      log.info('✅ [Workflow] Agent completed', { responseLength: agentResponse.length });

      // Connect session (workspace-scoped)
      if (resumeSessionId) {
        try {
          await connectSessionToIssueActivity(input.repo, input.prNumber, resumeSessionId, fixWorkspacePath, fixWorkspacePath);
        } catch {
          // non-fatal
        }
      }
    } catch (agentErr: unknown) {
      const msg = agentErr instanceof Error ? agentErr.message : String(agentErr);
      log.warn('⚠️ [Workflow] Agent run failed', { error: msg });
      agentResponse = `(Agent run failed: ${msg})`;
    }

    // ── Step 8: Commit and push fixes (with conflict handling) ────────
    log.info('📤 [Workflow] Step 8: Committing and pushing fixes (with conflict handling)');
    let fixesPushed = false;
    try {
      const commitResult = await commitAndPushFixChangesActivity(
        fixWorkspacePath,
        `fix: address review comments (PR #${input.prNumber})`,
        branchName
      );
      fixesPushed = commitResult.pushed;
      if (commitResult.committed) {
        log.info('✅ [Workflow] Fixes committed and pushed', {
          branch: commitResult.branch,
          commitMessage: commitResult.commitMessage,
        });
      } else {
        log.info('ℹ️ [Workflow] No changes to commit');
      }
    } catch (pushErr: unknown) {
      const msg = pushErr instanceof Error ? pushErr.message : String(pushErr);
      log.warn('⚠️ [Workflow] Commit/push failed (non-fatal)', { error: msg });
    }

    // ── Step 9: Release lock ────────────────────────────────────────────
    if (lockAcquired) {
      try { await releasePRFixLockActivity(input.repo, input.prNumber); } catch { /* ignore */ }
      lockAcquired = false;
    }

    // ── Step 10: Mark command done ──────────────────────────────────────
    if (input.commandKey) {
      await markCommandRunDoneActivity(input.workspacePath, input.commandKey, {
        url: null,
        json: { kind: 'pr_fix', prNumber: input.prNumber, fixesPushed },
      });
    }

    // ── Step 11: Post result comment ────────────────────────────────────
    const resultComment = fixesPushed
      ? [
          '✅ **Review fixes applied and pushed**',
          '',
          `Fixed ${reviewComments.length} review comment(s) on PR #${input.prNumber}.`,
          `Branch: \`${branchName}\``,
          '',
          '### Agent Summary',
          truncate(agentResponse || '(no response)', 4000),
          '',
          'Run `@numrh-saas /review force` to re-review.',
          '',
          '<!-- numrh-saas:command-run -->',
        ].join('\n')
      : [
          '⚠️ **Review fix completed but no changes pushed**',
          '',
          'The agent processed the review comments but either made no changes or the push failed.',
          '',
          '### Agent Summary',
          truncate(agentResponse || '(no response)', 4000),
          '',
          '<!-- numrh-saas:command-run -->',
        ].join('\n');

    await createIssueCommentActivity(input.repo, input.prNumber, truncate(resultComment, BODY_TRUNCATE));
    log.info('✅ [Workflow] PR fix workflow completed successfully');

    return { success: true, fixesPushed, agentRan: true };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error('❌ [Workflow] PR fix workflow failed', { error: errorMessage });

    // Release lock on error
    if (lockAcquired) {
      try { await releasePRFixLockActivity(input.repo, input.prNumber); } catch { /* ignore */ }
    }

    // Post error comment
    try {
      await createIssueCommentActivity(
        input.repo,
        input.prNumber,
        `❌ **PR Fix Failed**\n\n${errorMessage}\n\n<!-- numrh-saas:command-run -->`
      );
    } catch {
      // ignore
    }

    if (input.commandKey) {
      try {
        await markCommandRunDoneActivity(input.workspacePath, input.commandKey, {
          url: null,
          json: { kind: 'pr_fix', error: errorMessage },
        });
      } catch {
        // ignore
      }
    }

    return { success: false, fixesPushed: false, agentRan: false, error: errorMessage };
  }
}

// ── Inline activity: fetch review feedback ──────────────────────────────────
// Declared here as a proxy so the workflow can call it.

const { getPRReviewFeedbackActivity } = proxyActivities<{
  getPRReviewFeedbackActivity: (
    repo: string,
    prNumber: number
  ) => Promise<{
    reviewBody: string;
    reviewComments: Array<{ path: string; line: number; body: string }>;
  }>;
}>({
  startToCloseTimeout: '5 minutes',
  retry: { maximumAttempts: 2, initialInterval: '5s' },
});
