/**
 * Unit tests for decision contract (validateDecisionOutput, schemas)
 */
import { describe, it, expect } from 'vitest';
import {
  decisionOutputSchema,
  decisionScoreBreakdownSchema,
  decisionRoutingSchema,
  validateDecisionOutput,
} from '../decision.contract.js';

describe('decision.contract', () => {
  const validBreakdown = {
    impact: 0.8,
    risk: 0.2,
    confidence: 0.9,
    cost: 0.3,
    deadline: 0.5,
  };

  const validOutput = {
    selectedAgentId: 'agent-1',
    selectedSkillIds: ['skill-a'],
    score: 0.85,
    scoreBreakdown: validBreakdown,
    confidence: 0.9,
    requiresEscalation: false,
    routing: [{ stage: 'planning', model: 'gpt-4' }],
    traceId: 'trace-123',
  };

  describe('decisionScoreBreakdownSchema', () => {
    it('accepts valid breakdown', () => {
      const out = decisionScoreBreakdownSchema.parse(validBreakdown);
      expect(out.impact).toBe(0.8);
      expect(out.deadline).toBe(0.5);
    });

    it('rejects value out of range', () => {
      expect(() =>
        decisionScoreBreakdownSchema.parse({ ...validBreakdown, impact: 1.5 })
      ).toThrow();
    });
  });

  describe('decisionRoutingSchema', () => {
    it('accepts valid stage and model', () => {
      const out = decisionRoutingSchema.parse({ stage: 'triage', model: 'gpt-4' });
      expect(out.stage).toBe('triage');
      expect(out.model).toBe('gpt-4');
    });

    it('accepts planValidation stage', () => {
      const out = decisionRoutingSchema.parse({ stage: 'planValidation', model: 'claude' });
      expect(out.stage).toBe('planValidation');
    });
  });

  describe('decisionOutputSchema', () => {
    it('accepts valid output with optional escalationReason', () => {
      const out = decisionOutputSchema.parse({
        ...validOutput,
        escalationReason: 'Low confidence',
      });
      expect(out.escalationReason).toBe('Low confidence');
    });

    it('defaults selectedSkillIds and routing to empty arrays', () => {
      const minimal = {
        selectedAgentId: null,
        score: 0.5,
        scoreBreakdown: validBreakdown,
        confidence: 0.5,
        requiresEscalation: false,
        traceId: 't1',
      };
      const out = decisionOutputSchema.parse(minimal);
      expect(out.selectedSkillIds).toEqual([]);
      expect(out.routing).toEqual([]);
    });
  });

  describe('validateDecisionOutput', () => {
    it('returns parsed output for valid input', () => {
      const result = validateDecisionOutput(validOutput);
      expect(result.traceId).toBe('trace-123');
      expect(result.selectedAgentId).toBe('agent-1');
    });

    it('throws for invalid input', () => {
      expect(() => validateDecisionOutput({})).toThrow();
      expect(() => validateDecisionOutput({ ...validOutput, traceId: '' })).toThrow();
    });
  });
});
