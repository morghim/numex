import { describe, expect, it } from 'vitest';
import { criticMergeService } from '../critic-merge.service.js';

describe('CriticMergeService', () => {
  it('passes merge when there are strong successful signals', () => {
    const result = criticMergeService.merge({
      mainOutput: 'Implemented changes and all checks pass.',
      subagentResults: [
        { subagentName: 'research', output: 'Patterns identified and validated.', success: true },
        { subagentName: 'terminal', output: 'Build and tests succeeded.', success: true },
      ],
      required: false,
    });

    expect(result.verdict).toBe('pass');
    expect(result.conflicts).toHaveLength(0);
    expect(result.confidence).toBeGreaterThan(0.55);
    expect(result.mergedOutput).toContain('## Critic Merge');
  });

  it('requests review when critic is required without successful subagents', () => {
    const result = criticMergeService.merge({
      mainOutput: 'Not sure this is complete. TODO follow up.',
      subagentResults: [{ subagentName: 'research', output: 'FAILED due to timeout', success: false }],
      required: true,
    });

    expect(result.verdict).toBe('needs-review');
    expect(result.conflicts.length).toBeGreaterThan(0);
    expect(result.confidence).toBeLessThan(0.55);
  });
});
