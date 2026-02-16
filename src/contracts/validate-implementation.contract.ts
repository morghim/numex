/**
 * Validate-Implementation Result Contract
 *
 * Defines the shape of CommandRun.resultJson for /validate-implementation so that the
 * validate workflow (writer) and fix-validate handler (reader) stay in sync.
 *
 * resultJson contract:
 * - kind: 'validate-implementation' (discriminator)
 * - coverageReport: string — short summary (e.g. "covers all needs" or list of missing items)
 * - gaps: array of { description, severity?, file?, suggestedFix? } — each gap to fix
 * - runAt?: string — ISO timestamp when validation ran (for stale-validate note)
 *
 * Writer: validate-implementation workflow stores this via markCommandRunDoneActivity(..., { json: storedResult }).
 * Reader: fix-validate command uses parseValidateImplementationResult(run.resultJson) to load and build the fix prompt.
 */

import { z } from 'zod';

export const validateImplementationGapSeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type ValidateImplementationGapSeverity = z.infer<typeof validateImplementationGapSeveritySchema>;

/** Single gap: required description; optional severity, file path, suggested fix */
export const validateImplementationGapSchema = z.object({
  description: z.string().min(1),
  severity: validateImplementationGapSeveritySchema.optional(),
  file: z.string().optional(),
  suggestedFix: z.string().optional(),
});
export type ValidateImplementationGap = z.infer<typeof validateImplementationGapSchema>;

/** Result stored in command_runs.result_json for /validate-implementation. See file doc for full contract. */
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
