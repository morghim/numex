/**
 * Plan-validation activities
 * Temporal activities for validating a generated plan against goal and issue context (second model).
 */

import { logger } from '../../utils/logger.js';
import { config } from '../../config/index.js';
import { cursorAgentService } from '../../services/cursor-agent.service.js';
import { modelRoutingService } from '../../services/model-routing.service.js';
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

export interface ValidatePlanActivityOutput {
  gaps: PlanValidationGap[];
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
    logger.info('🔍 [Activity] Plan validation disabled (PLAN_VALIDATION_ENABLED=false)');
    return { gaps: [] };
  }

  logger.info('🔍 [Activity] Plan validation started', {
    planLength: input.planText?.length ?? 0,
    hasIssueDetails: !!input.issueDetails,
  });

  try {
    const routing = modelRoutingService.route('planValidation');
    logger.info(`   Model stage: planValidation, model: ${routing.model}`);

    const prompt = buildValidationPrompt(input);
    const response = await cursorAgentService.spawnAgentAndCollectResponse(
      prompt,
      input.workspacePath,
      {
        timeout: VALIDATION_TIMEOUT_MS,
        model: routing.model,
      }
    );

    const text = typeof response === 'string' ? response : response.text;
    const parsed = parsePlanValidationOutput(text ?? '');
    const gaps = parsed?.gaps ?? [];

    logger.info('✅ [Activity] Plan validation completed', { gapCount: gaps.length });
    return { gaps };
  } catch (error: unknown) {
    logger.warn('⚠️ [Activity] Plan validation failed (returning empty gaps)', {
      error: (error as Error).message,
    });
    return { gaps: [] };
  }
}
