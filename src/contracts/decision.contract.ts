import { z } from 'zod';

export const decisionScoreBreakdownSchema = z.object({
  impact: z.number().min(0).max(1),
  risk: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
  cost: z.number().min(0).max(1),
  deadline: z.number().min(0).max(1),
});

export const decisionRoutingSchema = z.object({
  stage: z.enum(['triage', 'planning', 'coding', 'review', 'planValidation']),
  model: z.string().min(1),
});

export const decisionOutputSchema = z.object({
  selectedAgentId: z.string().nullable(),
  selectedSkillIds: z.array(z.string()).default([]),
  score: z.number().min(0).max(1),
  scoreBreakdown: decisionScoreBreakdownSchema,
  confidence: z.number().min(0).max(1),
  requiresEscalation: z.boolean(),
  escalationReason: z.string().optional(),
  routing: z.array(decisionRoutingSchema).default([]),
  traceId: z.string().min(1),
});

export type DecisionOutputContract = z.infer<typeof decisionOutputSchema>;

export function validateDecisionOutput(input: unknown): DecisionOutputContract {
  return decisionOutputSchema.parse(input);
}
