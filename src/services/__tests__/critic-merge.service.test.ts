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

  it('includes pass action when verdict is pass', () => {
    const result = criticMergeService.merge({
      mainOutput: 'Done. All tests pass.',
      subagentResults: [
        { subagentName: 'a', output: 'OK', success: true },
        { subagentName: 'b', output: 'OK', success: true },
      ],
      required: false,
    });
    expect(result.verdict).toBe('pass');
    expect(result.mergedOutput).toContain('continue with normal finalization');
  });

  it('detects low-certainty language and adds conflict', () => {
    const result = criticMergeService.merge({
      mainOutput: 'Implementation is uncertain about edge cases.',
      subagentResults: [{ subagentName: 'x', output: 'not sure', success: true }],
      required: false,
    });
    expect(result.conflicts).toContain('low-certainty-language-detected');
    expect(result.verdict).toBe('needs-review');
  });

  it('detects open follow-ups and adds conflict', () => {
    const result = criticMergeService.merge({
      mainOutput: 'Done. TODO: add follow up tasks.',
      subagentResults: [{ subagentName: 'x', output: 'follow up needed', success: true }],
      required: false,
    });
    expect(result.conflicts.some((c) => c.includes('follow-up'))).toBe(true);
  });

  it('adds subagent-failures conflict and lists failed names in output', () => {
    const result = criticMergeService.merge({
      mainOutput: 'Done.',
      subagentResults: [
        { subagentName: 'runner', output: 'OK', success: true },
        { subagentName: 'linter', output: 'Failed', success: false },
        { subagentName: 'tests', output: 'Error', success: false },
      ],
      required: false,
    });
    expect(result.conflicts).toContain('subagent-failures:linter,tests');
    expect(result.mergedOutput).toContain('Conflicts:');
    expect(result.mergedOutput).toContain('linter');
    expect(result.verdict).toBe('needs-review');
  });
});
