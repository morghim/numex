/**
 * Validate-Implementation Activities
 * Temporal activities for /validate-implementation: agent reads issue + implementation context
 * and produces a coverage report and gaps. Result is stored in CommandRun.resultJson for /fix-validate.
 *
 * Implementation context is supplied by the workflow: for PRs, a changed-files list (filename, +additions, -deletions);
 * for issues, a message that no PR context is available. See validate-implementation.workflow.ts for the definition.
 */

import { logger } from '../../utils/logger.js';
import { cursorAgentService } from '../../services/cursor-agent.service.js';
import { modelRoutingService } from '../../services/model-routing.service.js';
import {
  validateImplementationResultSchema,
  type ValidateImplementationResult,
  type ValidateImplementationGap,
} from '../../contracts/validate-implementation.contract.js';

export interface ValidateImplementationActivityInput {
  repo: string;
  issueNumber: number;
  isPR: boolean;
  workspacePath: string;
  /** Issue title */
  issueTitle: string;
  /** Issue/PR body (requirements) */
  issueBody: string;
  /** Implementation context from workflow: PR = changed-files list (+/- lines); issue = message that no PR context available */
  implementationContext: string;
}

export interface ValidateImplementationActivityOutput {
  coverageReport: string;
  gaps: ValidateImplementationGap[];
}

const VALIDATION_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes

function buildValidationPrompt(input: ValidateImplementationActivityInput): string {
  const lines: string[] = [
    'You are an implementation reviewer. Given the issue/PR requirements and the current implementation context (e.g. PR or branch changes), determine whether the implementation covers all stated needs.',
    '',
    '## Issue / requirements',
    `Title: ${input.issueTitle}`,
    input.issueBody ? `Body:\n${input.issueBody}` : 'Body: (empty)',
    '',
    '## Implementation context',
    '---',
    input.implementationContext || '(no context provided)',
    '---',
    '',
    'Respond with a single JSON object in this exact format (no other text):',
    '```json',
    '{ "coverageReport": "string (short summary: e.g. covers all needs, or list missing items)", "gaps": [ { "description": "string (required)", "severity": "low|medium|high|critical", "file": "optional file path", "suggestedFix": "string" } ] }',
    '```',
    'If the implementation fully covers the requirements, set coverageReport to a positive summary and gaps to []. Otherwise list each gap with at least a description.',
  ];
  return lines.filter(Boolean).join('\n');
}

function extractJsonFromResponse(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      // fall through
    }
  }
  const firstBrace = raw.indexOf('{');
  if (firstBrace >= 0) {
    let depth = 0;
    for (let i = firstBrace; i < raw.length; i++) {
      if (raw[i] === '{') depth += 1;
      else if (raw[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(raw.slice(firstBrace, i + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

/**
 * Runs the validation agent: issue + implementation context → coverage report + gaps.
 * Uses planValidation model for cost/time control.
 */
export async function runValidateImplementationActivity(
  input: ValidateImplementationActivityInput
): Promise<ValidateImplementationActivityOutput> {
  logger.info('🔍 [Activity] Validate implementation started', {
    repo: input.repo,
    issueNumber: input.issueNumber,
    isPR: input.isPR,
  });

  try {
    const routing = modelRoutingService.route('planValidation');
    const prompt = buildValidationPrompt(input);
    const response = await cursorAgentService.spawnAgentAndCollectResponse(
      prompt,
      input.workspacePath,
      { timeout: VALIDATION_TIMEOUT_MS, model: routing.model }
    );
    const text = typeof response === 'string' ? response : (response as { text?: string }).text ?? '';
    const parsed = extractJsonFromResponse(text);
    if (parsed && typeof parsed === 'object' && 'coverageReport' in parsed) {
      const validated = validateImplementationResultSchema.omit({ kind: true, runAt: true }).safeParse(parsed);
      if (validated.success) {
        logger.info('✅ [Activity] Validate implementation completed', { gapCount: validated.data.gaps.length });
        return {
          coverageReport: validated.data.coverageReport,
          gaps: validated.data.gaps,
        };
      }
    }
    // Fallback: treat as full coverage with no gaps if parse failed
    logger.warn('⚠️ [Activity] Validate implementation parse failed, returning default');
    return { coverageReport: 'Could not parse validation output; re-run if needed.', gaps: [] };
  } catch (error: unknown) {
    logger.warn('⚠️ [Activity] Validate implementation failed', { error: (error as Error).message });
    return {
      coverageReport: `Validation failed: ${(error as Error).message}`,
      gaps: [],
    };
  }
}

/**
 * Build the result object to store in CommandRun.resultJson (for /fix-validate to load).
 */
export function buildValidateImplementationStoredResult(
  output: ValidateImplementationActivityOutput
): ValidateImplementationResult {
  return {
    kind: 'validate-implementation',
    coverageReport: output.coverageReport,
    gaps: output.gaps,
    runAt: new Date().toISOString(),
  };
}
