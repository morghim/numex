import { z } from 'zod';

/** Severity of a plan-validation gap */
export const planValidationGapSeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type PlanValidationGapSeverity = z.infer<typeof planValidationGapSeveritySchema>;

/** Single gap: missing or inconsistent item vs goal/issues */
export const planValidationGapSchema = z.object({
  description: z.string().min(1),
  severity: planValidationGapSeveritySchema.optional(),
  category: z.string().optional(),
  suggestedFix: z.string().optional(),
});
export type PlanValidationGap = z.infer<typeof planValidationGapSchema>;

/** Structured output from plan-validation model */
export const planValidationOutputSchema = z.object({
  gaps: z.array(planValidationGapSchema).default([]),
});
export type PlanValidationOutputContract = z.infer<typeof planValidationOutputSchema>;

function extractJsonBlock(raw: string): string | null {
  const fenced = raw.match(/```json\s*([\s\S]*?)\s*```/i) || raw.match(/```\s*([\s\S]*?)\s*```/);
  if (fenced?.[1]) {
    return fenced[1];
  }

  const firstBrace = raw.indexOf('{');
  if (firstBrace < 0) {
    return null;
  }

  let depth = 0;
  for (let i = firstBrace; i < raw.length; i++) {
    if (raw[i] === '{') {
      depth += 1;
    } else if (raw[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return raw.slice(firstBrace, i + 1);
      }
    }
  }

  return null;
}

/**
 * Parse plan-validation model output. On invalid/empty JSON or schema failure, returns null
 * so callers can defensively use gaps: [].
 */
export function parsePlanValidationOutput(raw: string): PlanValidationOutputContract | null {
  const json = extractJsonBlock(raw);
  if (!json) {
    return null;
  }

  try {
    const parsed = JSON.parse(json);
    return planValidationOutputSchema.parse(parsed);
  } catch {
    return null;
  }
}
