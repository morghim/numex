/**
 * Plan-validation activities
 * Temporal activities for validating a generated plan against goal and issue context (second model).
 * Also: save/get validation result + timestamp for human validation timeout/skip (Issue #90).
 */

import { logger } from '../../utils/logger.js';
import { config } from '../../config/index.js';
import { cursorAgentService } from '../../services/cursor-agent.service.js';
import { modelRoutingService } from '../../services/model-routing.service.js';
import { planValidationService } from '../../services/plan-validation.service.js';
import {
  parsePlanValidationOutput,
  type PlanValidationGap,
} from '../../contracts/plan-validation.contract.js';

/** Goal context for validation */
export interface ValidatePlanGoalContext {
  title: string;
  description?: string;
  prompt?: string;
}

/** Issue details when present (e.g. from PlanningWorkflowInput.issueDetails) */
export interface ValidatePlanIssueDetails {
  title: string;
  body: string;
  url?: string;
  number: number;
  labels?: string[];
  assignees?: string[];
}

export interface ValidatePlanActivityInput {
  planText: string;
  goalContext: ValidatePlanGoalContext;
  issueDetails?: ValidatePlanIssueDetails;
  workspacePath: string;
}

export type PlanValidationDecisionResult = 'approved' | 'rejected';

export interface ValidatePlanActivityOutput {
  gaps: PlanValidationGap[];
  /** Automated decision from gap severity: rejected if any critical/high; else approved. */
  decision: PlanValidationDecisionResult;
  /** Human-readable reason (e.g. "Rejected: 1 critical, 2 high gaps" or "Approved: no critical or high gaps"). */
  reason: string;
}

// Limit cost/latency: dedicated model (MODEL_PLAN_VALIDATION) + bounded timeout
const VALIDATION_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes

function buildValidationPrompt(input: ValidatePlanActivityInput): string {
  const { planText, goalContext, issueDetails } = input;
  const lines: string[] = [
    'You are a plan reviewer. Given a generated execution plan and the original goal/issue context, identify gaps: missing coverage, inconsistencies, or unclear items.',
    '',
    '## Goal context',
    `Title: ${goalContext.title}`,
    goalContext.description ? `Description:\n${goalContext.description}` : '',
    goalContext.prompt ? `Additional prompt:\n${goalContext.prompt}` : '',
    '',
  ];
  if (issueDetails) {
    lines.push(
      '## Issue context',
      `Issue #${issueDetails.number}: ${issueDetails.title}`,
      issueDetails.body ? `Body:\n${issueDetails.body}` : '',
      issueDetails.url ? `URL: ${issueDetails.url}` : '',
      ''
    );
  }
  lines.push(
    '## Generated plan',
    '---',
    planText,
    '---',
    '',
    'Respond with a single JSON object in this exact format (no other text):',
    '```json',
    '{ "gaps": [ { "description": "string (required)", "severity": "low|medium|high|critical", "category": "string", "suggestedFix": "string" } ] }',
    '```',
    'List each gap with at least a description. Use severity/category/suggestedFix when helpful. If there are no gaps, return { "gaps": [] }.'
  );
  return lines.filter(Boolean).join('\n');
}

/**
 * Validates a generated plan against goal and issue context using a separate model (planValidation stage).
 * Returns structured gaps; on parse failure or activity error, returns empty gaps (defensive).
 */
export async function validatePlanActivity(
  input: ValidatePlanActivityInput
): Promise<ValidatePlanActivityOutput> {
  if (!config.planValidationEnabled) {
    logger.info('🔍 [Activity] Plan validation disabled (ENABLE_PLAN_VALIDATION=false or PLAN_VALIDATION_ENABLED=false)');
    return {
      gaps: [],
      decision: 'approved' as PlanValidationDecisionResult,
      reason: 'Approved: plan validation disabled.',
    };
  }

  logger.info('🔍 [Activity] Plan validation started', {
    planLength: input.planText?.length ?? 0,
    hasIssueDetails: !!input.issueDetails,
  });

  try {
    const routing = modelRoutingService.route('planValidation');
    logger.info(`   Model stage: planValidation, model: ${routing.model}`);

    const prompt = buildValidationPrompt(input);
    let response = await cursorAgentService.spawnAgentAndCollectResponse(
      prompt,
      input.workspacePath,
      {
        timeout: VALIDATION_TIMEOUT_MS,
        model: routing.model,
      }
    );

    let text = typeof response === 'string' ? response : response.text;
    let parsed = parsePlanValidationOutput(text ?? '');

    // One minimal retry on parse failure (Zod/JSON) to save tokens vs full re-prompt
    if (!parsed && (text ?? '').trim().length > 0) {
      logger.info('🔄 [Activity] Plan validation parse failed, one retry with fix-JSON prompt');
      const fixPrompt = `Your previous response was invalid JSON. Reply with ONLY a valid JSON object: {"gaps": [{"description": "string", "severity": "low|medium|high|critical", "suggestedFix": "string"}]}. No markdown, no explanation.\n\nPrevious response:\n${(text ?? '').slice(0, 500)}`;
      response = await cursorAgentService.spawnAgentAndCollectResponse(
        fixPrompt,
        input.workspacePath,
        { timeout: VALIDATION_TIMEOUT_MS, model: routing.model }
      );
      text = typeof response === 'string' ? response : response.text;
      parsed = parsePlanValidationOutput(text ?? '');
    }

    const gaps = parsed?.gaps ?? [];

    const critical = gaps.filter((g) => g.severity === 'critical').length;
    const high = gaps.filter((g) => g.severity === 'high').length;
    const decision: PlanValidationDecisionResult =
      critical > 0 || high > 0 ? 'rejected' : 'approved';
    const reason =
      decision === 'rejected'
        ? `Rejected: ${critical} critical, ${high} high gap(s).`
        : `Approved: no critical or high gaps${gaps.length > 0 ? ` (${gaps.length} lower-severity gap(s))` : ''}.`;

    logger.info('✅ [Activity] Plan validation completed', {
      gapCount: gaps.length,
      decision,
      reason: reason.slice(0, 80),
    });
    return { gaps, decision, reason };
  } catch (error: unknown) {
    logger.warn('⚠️ [Activity] Plan validation failed (returning empty gaps, approved)', {
      error: (error as Error).message,
    });
    return {
      gaps: [],
      decision: 'approved' as PlanValidationDecisionResult,
      reason: 'Approved: validation step did not run or failed (no gaps).',
    };
  }
}

// ─── Validation result storage (Issue #90: timeout / skip validation) ───────

export interface SavePlanValidationPendingInput {
  workspacePath: string;
  projectId: string;
  taskId: string;
  repo: string;
  issueNumber: number;
  /** When true, store result as 'approved' immediately so create-issues is not blocked. */
  skipHumanValidation?: boolean;
  /** Optional: automated validation result (approved/rejected) from validatePlanActivity. */
  validationResult?: 'approved' | 'rejected' | 'pending';
  /** Optional: reason for the result (e.g. from automated validation). */
  reason?: string | null;
}

/**
 * Saves a plan validation record with result 'pending' (or 'approved' if skipHumanValidation).
 * Call when planning workflow completes so downstream can gate create-issues on getOrSetPlanValidationResult.
 */
export async function savePlanValidationPendingActivity(input: SavePlanValidationPendingInput): Promise<{ saved: boolean }> {
  try {
    const validationResult =
      input.skipHumanValidation
        ? 'approved'
        : (input.validationResult ?? 'pending');
    await planValidationService.savePending({
      workspacePath: input.workspacePath,
      projectId: input.projectId,
      taskId: input.taskId,
      repo: input.repo,
      issueNumber: input.issueNumber,
      validationResult,
      reason: input.reason ?? null,
    });
    logger.info('✅ [Activity] Plan validation saved', {
      taskId: input.taskId,
      validationResult,
      hasReason: !!input.reason,
    });
    return { saved: true };
  } catch (error: unknown) {
    logger.warn('⚠️ [Activity] Failed to save plan validation pending', { error: (error as Error).message });
    return { saved: false };
  }
}

export interface GetOrSetPlanValidationResultInput {
  workspacePath: string;
  projectId: string;
  taskId: string;
}

export interface GetOrSetPlanValidationResultOutput {
  result: 'approved' | 'rejected' | 'skipped';
  resultAt: string;
  reason: string | null;
  fromTimeout: boolean;
}

function toOutput(decision: { result: string; resultAt: string; reason: string | null; fromTimeout: boolean }): GetOrSetPlanValidationResultOutput {
  return {
    result: decision.result as 'approved' | 'rejected' | 'skipped',
    resultAt: decision.resultAt,
    reason: decision.reason,
    fromTimeout: decision.fromTimeout,
  };
}

/**
 * Returns the validation decision for this task, applying timeout/skip if still pending and timeout elapsed.
 * Use to gate "create issues from plan": only run when result === 'approved'.
 * Returns null if no record exists or still pending and timeout not yet reached.
 */
export async function getOrSetPlanValidationResultActivity(
  input: GetOrSetPlanValidationResultInput
): Promise<GetOrSetPlanValidationResultOutput | null> {
  try {
    const decision = await planValidationService.getOrSetWithTimeout(
      input.workspacePath,
      input.projectId,
      input.taskId
    );
    return decision ? toOutput(decision) : null;
  } catch (error: unknown) {
    logger.warn('⚠️ [Activity] getOrSetPlanValidationResult failed', { error: (error as Error).message });
    return null;
  }
}
