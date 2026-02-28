/**
 * PR Review Workflow
 * Orchestrates PR review: checkout, run agent review, verify/submit review, cleanup, post results.
 */

import { proxyActivities, log } from '@temporalio/workflow';
import type * as githubActivities from '../activities/github.activities.js';
import type * as fileActivities from '../activities/file.activities.js';
import type * as prReviewActivities from '../activities/pr-review.activities.js';
import type * as learningActivities from '../activities/learning.activities.js';

export interface PRReviewWorkflowInput {
  repo: string;
  prNumber: number;
  workspacePath: string;
  /** Optional: for idempotency / command run tracking */
  commandKey?: string;
  /** Optional: run ESLint/Semgrep before agent and inject findings into prompt */
  preReviewTools?: { eslint?: boolean; semgrep?: boolean };
}

export interface PRReviewWorkflowOutput {
  success: boolean;
  snapshotPath: string | null;
  reviewSubmitted: boolean;
  reviewUrl: string | null;
  error?: string;
}

const {
  createPRCheckoutWorktreeActivity,
  getPRDetailsActivity,
  createIssueCommentActivity,
} = proxyActivities<typeof githubActivities>({
  startToCloseTimeout: '10 minutes',
  retry: { maximumAttempts: 2, initialInterval: '5s' },
});

const { cleanupWorkspaceSnapshotActivity } = proxyActivities<typeof fileActivities>({
  startToCloseTimeout: '2 minutes',
  retry: { maximumAttempts: 2 },
});

const {
  runPRReviewWithAgentActivity,
  runPreReviewToolsActivity,
  verifyPRReviewSubmissionActivity,
  submitPRReviewActivity,
  markCommandRunDoneActivity,
  getPRDiffLineMapSerializableActivity,
  getPRDiffWithContextSerializableActivity,
} = proxyActivities<typeof prReviewActivities>({
  startToCloseTimeout: '20 minutes', // agent can run long
  retry: { maximumAttempts: 2, initialInterval: '30s' },
});

const {
  recordReviewFeedbackActivity: _recordReviewFeedbackActivity,
  recordReviewFeedbackBatchActivity,
  buildLearnedContextActivity,
} = proxyActivities<typeof learningActivities>({
  startToCloseTimeout: '2 minutes',
  retry: { maximumAttempts: 1 },
});

/** Build review body from review result (deterministic). */
function buildReviewBody(review: prReviewActivities.PRReviewResultSerializable): string {
  const parts = [
    '## /review — Comprehensive Review',
    '',
    review.summary || '',
    '',
  ];
  if (review.todoCoverage && review.todoCoverage.totalTodos > 0) {
    parts.push('### Todo Coverage', '');
    parts.push(
      `**Status:** ${review.todoCoverage.coveredTodos}/${review.todoCoverage.totalTodos} todos covered (${Math.round((review.todoCoverage.coveredTodos / review.todoCoverage.totalTodos) * 100)}%)`,
      ''
    );
    if (review.todoCoverage.coveredTodosList.length > 0) {
      parts.push('#### ✅ Covered Todos:', '');
      review.todoCoverage.coveredTodosList.forEach((todo) => {
        parts.push(`- **[${todo.priority.toUpperCase()}]** ${todo.title}`);
      });
      parts.push('');
    }
    if (review.todoCoverage.missingTodos.length > 0) {
      parts.push('#### ❌ Missing Todos:', '');
      review.todoCoverage.missingTodos.forEach((todo) => {
        parts.push(`- **[${todo.priority.toUpperCase()}]** ${todo.title}`);
        parts.push(`  - **Reason:** ${todo.reason}`);
        if (todo.suggestedFiles && todo.suggestedFiles.length > 0) {
          parts.push(`  - **Files to check:** ${todo.suggestedFiles.join(', ')}`);
        }
        if (todo.description) {
          parts.push(
            `  - **Description:** ${todo.description.substring(0, 200)}${todo.description.length > 200 ? '...' : ''}`
          );
        }
      });
      parts.push('');
    }
  }
  parts.push(
    '### Business Logic Review',
    review.businessLogicIssues.length > 0
      ? review.businessLogicIssues
          .map((i) => `- **${i.severity.toUpperCase()}** in \`${i.file}\` (line ${i.line}): ${i.description}`)
          .join('\n')
      : '- ✅ No business logic issues found',
    '',
    '### Code Quality Review',
    review.codeQualityIssues.length > 0
      ? review.codeQualityIssues
          .map((i) => `- **${i.severity.toUpperCase()}** in \`${i.file}\` (line ${i.line}): ${i.description}`)
          .join('\n')
      : '- ✅ Code quality is good',
    '',
    '### Security Review',
    review.securityIssues.length > 0
      ? review.securityIssues
          .map((i) => `- **${i.severity.toUpperCase()}** in \`${i.file}\` (line ${i.line}): ${i.description}`)
          .join('\n')
      : '- ✅ No security issues found',
    '',
    '### Technical Review',
    review.technicalIssues.length > 0
      ? review.technicalIssues
          .map((i) => `- **${i.severity.toUpperCase()}** in \`${i.file}\` (line ${i.line}): ${i.description}`)
          .join('\n')
      : '- ✅ No technical issues found',
    '',
    '### Recommendations',
    review.approved
      ? '- ✅ **Approved**: This PR looks good and can be merged.'
      : '- ⚠️ **Changes Requested**: Please address the issues above before merging.',
    '',
    '<!-- numrh-saas:command-run -->'
  );
  return review.reviewBody || parts.join('\n');
}

/** Format comment with code snippets (deterministic). */
function formatCommentWithSnippets(
  description: string,
  beforeCode?: string,
  afterCode?: string,
  contextBefore: string[] = [],
  contextAfter: string[] = []
): string {
  const parts: string[] = [description];
  if (beforeCode || afterCode) {
    parts.push('\n\n**Code Change:**\n');
    if (beforeCode) {
      parts.push('**Before:**\n```typescript\n');
      if (contextBefore.length > 0) parts.push(contextBefore.join('\n'), '\n');
      parts.push(`- ${beforeCode}`);
      if (contextAfter.length > 0) parts.push('\n', contextAfter.join('\n'));
      parts.push('\n```\n');
    }
    if (afterCode) {
      parts.push('**After (Suggested):**\n```typescript\n');
      if (contextBefore.length > 0) parts.push(contextBefore.join('\n'), '\n');
      parts.push(`+ ${afterCode}`);
      if (contextAfter.length > 0) parts.push('\n', contextAfter.join('\n'));
      parts.push('\n```\n');
    }
  }
  return parts.join('');
}

/** Build inline comments for submission: filter by line map and optionally enhance with diff context. */
function buildInlineCommentsForSubmit(
  review: prReviewActivities.PRReviewResultSerializable,
  lineMap: Record<string, number[]>,
  diffContext: Record<
    string,
    Array<{
      line: number;
      newLineNumber: number;
      oldLineNumber?: number;
      oldLine?: string;
      newLine?: string;
      contextBefore: string[];
      contextAfter: string[];
      changeType: 'added' | 'deleted' | 'modified';
    }>
  >
): Array<{ path: string; line: number; body: string; side: 'RIGHT' }> {
  const normalizePath = (p: string) => (p || '').replace(/^\.\/+/, '').trim();
  const allowed = (path: string, line: number): boolean => {
    const lines = lineMap[path] ?? lineMap[normalizePath(path)];
    return lines ? lines.includes(line) : false;
  };

  const out: Array<{ path: string; line: number; body: string; side: 'RIGHT' }> = [];
  const source = review.inlineComments && review.inlineComments.length > 0 ? review.inlineComments : review.comments;
  const max = 20;
  let count = 0;

  for (const c of source) {
    if (count >= max) break;
    const path = c.path;
    const line = c.line;
    if (!path || line <= 0 || !c.body?.trim()) continue;
    if (!allowed(path, line)) continue;

    let body = c.body;
    const fileChanges = diffContext[path] ?? diffContext[normalizePath(path)];
    if (fileChanges && !body.includes('```')) {
      const change = fileChanges.find((ch) => ch.newLineNumber === line || ch.line === line);
      if (change) {
        body = formatCommentWithSnippets(
          body,
          change.oldLine,
          change.newLine,
          change.contextBefore ?? [],
          change.contextAfter ?? []
        );
      }
    }
    const beforeCode = 'beforeCode' in c ? c.beforeCode : undefined;
    const afterCode = 'afterCode' in c ? c.afterCode : undefined;
    const contextBefore = 'contextBefore' in c ? c.contextBefore ?? [] : [];
    const contextAfter = 'contextAfter' in c ? c.contextAfter ?? [] : [];
    if (beforeCode !== undefined || afterCode !== undefined) {
      body = formatCommentWithSnippets(body, beforeCode, afterCode, contextBefore, contextAfter);
    }
    const side = 'side' in c && c.side ? (c.side as 'RIGHT') : 'RIGHT';
    out.push({ path, line, body, side });
    count += 1;
  }
  return out;
}

export async function prReviewWorkflow(input: PRReviewWorkflowInput): Promise<PRReviewWorkflowOutput> {
  log.info('🔍 [Workflow] PR review workflow started', { repo: input.repo, prNumber: input.prNumber });

  let snapshotPath: string | null = null;

  try {
    log.info('📸 [Workflow] Step 1: Creating PR checkout worktree');
    snapshotPath = await createPRCheckoutWorktreeActivity(input.repo, input.prNumber, input.workspacePath);
    log.info('✅ [Workflow] PR checkout worktree created', { snapshotPath });

    log.info('📋 [Workflow] Step 2: Getting PR details');
    const prDetails = await getPRDetailsActivity(input.repo, input.prNumber);
    log.info('✅ [Workflow] PR details retrieved', { title: prDetails.title });

    log.info('💬 [Workflow] Step 3: Posting initial comment');
    const initialComment = `🔍 **PR Review Started**\n\nReviewing PR #${input.prNumber}: ${prDetails.title}\n\nWorkspace prepared. Review in progress...\n\n<!-- numrh-saas:command-run -->`;
    await createIssueCommentActivity(input.repo, input.prNumber, initialComment);

    log.info('📋 [Workflow] Step 4a: Getting PR diff line map');
    const lineMap = await getPRDiffLineMapSerializableActivity(input.repo, input.prNumber);
    log.info('📋 [Workflow] Step 4b: Getting PR diff context');
    const diffContext = await getPRDiffWithContextSerializableActivity(input.repo, input.prNumber, 3);

    // Step 4c: Inject learned context from knowledge base (non-fatal)
    try {
      const learnedContext = await buildLearnedContextActivity(
        input.workspacePath,
        input.repo,
        prDetails.title
      );
      if (learnedContext.contextBlock) {
        log.info('📚 [Workflow] Learned context injected into review', {
          rulesIncluded: learnedContext.rulesIncluded,
          skillsIncluded: learnedContext.skillsIncluded,
          knowledgeIncluded: learnedContext.knowledgeIncluded,
        });
      }
    } catch (contextError: unknown) {
      const msg = contextError instanceof Error ? contextError.message : String(contextError);
      log.warn('⚠️ [Workflow] Learned context injection failed (non-fatal)', { error: msg });
    }

    let preReviewFindings: prReviewActivities.PreReviewFinding[] = [];
    if (input.preReviewTools && (input.preReviewTools.eslint || input.preReviewTools.semgrep)) {
      try {
        log.info('🔍 [Workflow] Step 4d: Running pre-review tools', input.preReviewTools);
        const preResult = await runPreReviewToolsActivity(snapshotPath, input.preReviewTools);
        preReviewFindings = preResult.findings || [];
        if (preReviewFindings.length > 0) {
          log.info('📋 [Workflow] Pre-review findings', { count: preReviewFindings.length });
        }
      } catch (preErr: unknown) {
        const msg = preErr instanceof Error ? preErr.message : String(preErr);
        log.warn('⚠️ [Workflow] Pre-review tools failed (non-fatal)', { error: msg });
      }
    }

    log.info('🤖 [Workflow] Step 5: Running PR review with agent');
    const { review, agentStartTime } = await runPRReviewWithAgentActivity(
      input.repo,
      input.prNumber,
      snapshotPath,
      preReviewFindings.length > 0 ? preReviewFindings : undefined
    );

    const reviewEvent = review.approved ? ('APPROVE' as const) : ('REQUEST_CHANGES' as const);
    const body = buildReviewBody(review);
    const inlineComments = buildInlineCommentsForSubmit(review, lineMap, diffContext);

    log.info('🔍 [Workflow] Step 6: Verifying review submission');
    const verification = await verifyPRReviewSubmissionActivity(input.repo, input.prNumber, agentStartTime);

    let reviewSubmitted = verification.submitted;
    let reviewUrl = verification.reviewUrl;
    let verifiedEvent = verification.reviewEvent || reviewEvent;

    if (!reviewSubmitted) {
      log.info('⚠️ [Workflow] Agent did not submit via MCP; submitting fallback review');
      const validComments = inlineComments.filter((c) => {
        const path = (c.path || '').replace(/^\.\/+/, '').trim();
        const lines = lineMap[path] ?? lineMap[c.path];
        return lines ? lines.includes(c.line) : false;
      });

      let fallback = await submitPRReviewActivity(
        input.repo,
        input.prNumber,
        body,
        reviewEvent,
        validComments
      );
      if (!fallback.url && validComments.length > 0) {
        log.warn('⚠️ [Workflow] Fallback review with inline comments failed, retrying without inline comments', {
          droppedComments: validComments.length,
        });
        fallback = await submitPRReviewActivity(input.repo, input.prNumber, body, reviewEvent, []);
      }
      if (fallback.url) {
        reviewUrl = fallback.url;
        reviewSubmitted = true;
        verifiedEvent = reviewEvent;
      }
    }

    // Step 6b: Learning loop — record review feedback for auto-rule generation (non-fatal)
    // Uses batch activity for efficiency (single transaction instead of N sequential calls)
    try {
      const allIssues = [
        ...(review.businessLogicIssues || []).map((i: Record<string, unknown>) => ({ ...i, type: 'business_logic' })),
        ...(review.codeQualityIssues || []).map((i: Record<string, unknown>) => ({ ...i, type: 'code_quality' })),
        ...(review.securityIssues || []).map((i: Record<string, unknown>) => ({ ...i, type: 'security' })),
        ...(review.technicalIssues || []).map((i: Record<string, unknown>) => ({ ...i, type: 'technical' })),
      ];
      if (allIssues.length > 0) {
        const feedbackItems = allIssues.map((issue: { type: string; description?: string; file?: string; severity?: string }) => ({
          projectId: input.repo,
          issueType: issue.type,
          description: issue.description || '',
          file: issue.file || '',
          severity: issue.severity || 'info',
        }));
        const batchResult = await recordReviewFeedbackBatchActivity(input.workspacePath, feedbackItems);
        log.info('🧠 [Workflow] Learning loop: batch recorded review feedback', {
          issueCount: allIssues.length,
          rulesGenerated: batchResult.rulesGenerated,
        });
      }
    } catch (learningError: unknown) {
      const msg = learningError instanceof Error ? learningError.message : String(learningError);
      log.warn('⚠️ [Workflow] Learning loop feedback recording failed (non-fatal)', { error: msg });
    }

    log.info('🧹 [Workflow] Step 7: Cleaning up snapshot');
    await cleanupWorkspaceSnapshotActivity(snapshotPath, input.workspacePath);
    snapshotPath = null;

    if (input.commandKey) {
      await markCommandRunDoneActivity(input.workspacePath, input.commandKey, {
        url: reviewUrl ?? undefined,
        json: {
          kind: 'pr_review',
          prNumber: input.prNumber,
          reviewId: verification.reviewId ?? (reviewSubmitted ? 'submitted_by_agent' : null),
          approved: review.approved,
          submittedByAgent: reviewSubmitted,
        },
      });
    }

    const submissionMethod = verification.submitted ? 'by agent via GitHub MCP' : 'via fallback mechanism';
    const finalComment =
      reviewSubmitted && reviewUrl
        ? `✅ **Comprehensive review submitted (${verifiedEvent})**\n\nSubmitted ${submissionMethod}.\n\n${reviewUrl}\n\n<!-- numrh-saas:command-run -->`
        : `⚠️ **Review completed but not submitted**\n\nThe agent has performed the review, but the review was not submitted to GitHub. Please check the logs for details.\n\n<!-- numrh-saas:command-run -->`;
    await createIssueCommentActivity(input.repo, input.prNumber, finalComment);

    log.info('✅ [Workflow] PR review workflow completed successfully');
    return {
      success: true,
      snapshotPath: null,
      reviewSubmitted,
      reviewUrl,
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    if (snapshotPath) {
      try {
        await cleanupWorkspaceSnapshotActivity(snapshotPath, input.workspacePath);
      } catch {
        // ignore
      }
    }

    try {
      await createIssueCommentActivity(
        input.repo,
        input.prNumber,
        `❌ **PR Review Failed**\n\n${errorMessage}\n\nPlease check the server logs for more details.\n\n<!-- numrh-saas:command-run -->`
      );
    } catch {
      // ignore
    }

    if (input.commandKey) {
      try {
        await markCommandRunDoneActivity(input.workspacePath, input.commandKey, {
          url: null,
          json: { kind: 'pr_review', error: errorMessage },
        });
      } catch {
        // ignore
      }
    }

    return {
      success: false,
      snapshotPath: null,
      reviewSubmitted: false,
      reviewUrl: null,
      error: errorMessage,
    };
  }
}
