/**
 * Unit tests for validate-implementation contract (parseValidateImplementationResult)
 */
import { describe, it, expect } from 'vitest';
import {
  parseValidateImplementationResult,
  validateImplementationResultSchema,
} from '../validate-implementation.contract.js';

describe('parseValidateImplementationResult', () => {
  it('parses valid result with kind and coverageReport', () => {
    const raw = {
      kind: 'validate-implementation',
      coverageReport: 'covers all needs',
      gaps: [],
    };
    const result = parseValidateImplementationResult(raw);
    expect(result).not.toBeNull();
    expect(result!.kind).toBe('validate-implementation');
    expect(result!.coverageReport).toBe('covers all needs');
    expect(result!.gaps).toEqual([]);
  });

  it('parses valid result with gaps and runAt', () => {
    const raw = {
      kind: 'validate-implementation',
      coverageReport: 'Missing tests',
      gaps: [
        { description: 'Add unit tests', severity: 'high', file: 'src/foo.ts' },
      ],
      runAt: '2025-01-01T00:00:00.000Z',
    };
    const result = parseValidateImplementationResult(raw);
    expect(result).not.toBeNull();
    expect(result!.gaps).toHaveLength(1);
    expect(result!.gaps[0].description).toBe('Add unit tests');
    expect(result!.gaps[0].severity).toBe('high');
    expect(result!.gaps[0].file).toBe('src/foo.ts');
    expect(result!.runAt).toBe('2025-01-01T00:00:00.000Z');
  });

  it('returns null for null or non-object', () => {
    expect(parseValidateImplementationResult(null)).toBeNull();
    expect(parseValidateImplementationResult(undefined)).toBeNull();
    expect(parseValidateImplementationResult('string')).toBeNull();
    expect(parseValidateImplementationResult(42)).toBeNull();
  });

  it('returns null when schema parse throws (invalid shape)', () => {
    const raw = { kind: 'wrong-kind', coverageReport: 'x' };
    const result = parseValidateImplementationResult(raw);
    expect(result).toBeNull();
  });

  it('returns null when gaps item is invalid', () => {
    const raw = {
      kind: 'validate-implementation',
      coverageReport: 'ok',
      gaps: [{ description: '' }],
    };
    const result = parseValidateImplementationResult(raw);
    expect(result).toBeNull();
  });
});

describe('validateImplementationResultSchema', () => {
  it('defaults gaps to empty array when omitted', () => {
    const parsed = validateImplementationResultSchema.parse({
      kind: 'validate-implementation',
      coverageReport: 'done',
    });
    expect(parsed.gaps).toEqual([]);
  });
});
