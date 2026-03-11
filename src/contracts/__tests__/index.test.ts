/**
 * Barrel export coverage: ensure contracts/index is loaded and re-exports work.
 */
import { describe, it, expect } from 'vitest';
import * as contracts from '../index.js';

describe('contracts index', () => {
  it('re-exports planning contract', () => {
    expect(contracts.planningTodoPrioritySchema).toBeDefined();
    expect(contracts.planningOutputSchema).toBeDefined();
  });

  it('re-exports review contract', () => {
    expect(contracts.reviewOutputSchema).toBeDefined();
  });

  it('re-exports plan-validation and decision contracts', () => {
    expect(contracts.planValidationOutputSchema).toBeDefined();
    expect(contracts.decisionOutputSchema).toBeDefined();
  });
});
