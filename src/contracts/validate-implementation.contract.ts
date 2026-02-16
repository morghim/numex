/**
 * Validate-Implementation Result Contract
 *
 * Stored in CommandRun.resultJson for /validate-implementation.
 * Consumed by /fix-validate to load the most recent validate result and fix reported gaps.
 */

import { z } from 'zod';

export const validateImplementationGapSeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type ValidateImplementationGapSeverity = z.infer<typeof validateImplementationGapSeveritySchema>;

export const validateImplementationGapSchema = z.object({
  description: z.string().min(1),
  severity: validateImplementationGapSeveritySchema.optional(),
  file: z.string().optional(),
  suggestedFix: z.string().optional(),
});
export type ValidateImplementationGap = z.infer<typeof validateImplementationGapSchema>;

/** Result stored in command_runs.result_json for /validate-implementation */
export const validateImplementationResultSchema = z.object({
  kind: z.literal('validate-implementation'),
  coverageReport: z.string(),
  gaps: z.array(validateImplementationGapSchema).default([]),
  runAt: z.string().optional(),
});
export type ValidateImplementationResult = z.infer<typeof validateImplementationResultSchema>;

export function parseValidateImplementationResult(
  raw: unknown
): ValidateImplementationResult | null {
  if (raw == null || typeof raw !== 'object') return null;
  try {
    return validateImplementationResultSchema.parse(raw);
  } catch {
    return null;
  }
}
