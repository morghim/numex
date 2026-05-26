/**
 * Unit tests for plan-validation contract (parsePlanValidationOutput)
 */
import { describe, it, expect } from 'vitest';
import { parsePlanValidationOutput } from '../plan-validation.contract.js';

describe('parsePlanValidationOutput', () => {
  it('parses valid JSON with gaps array', () => {
    const raw = `Some text
\`\`\`json
{
  "gaps": [
    { "description": "Missing rollback section" },
    { "description": "Unclear scope", "severity": "medium", "suggestedFix": "Add acceptance criteria" }
  ]
}
\`\`\``;
    const result = parsePlanValidationOutput(raw);
    expect(result).not.toBeNull();
    expect(result!.gaps).toHaveLength(2);
    expect(result!.gaps[0].description).toBe('Missing rollback section');
    expect(result!.gaps[1].severity).toBe('medium');
    expect(result!.gaps[1].suggestedFix).toBe('Add acceptance criteria');
  });

  it('parses valid JSON with empty gaps', () => {
    const raw = '```json\n{ "gaps": [] }\n```';
    const result = parsePlanValidationOutput(raw);
    expect(result).not.toBeNull();
    expect(result!.gaps).toEqual([]);
  });

  it('parses bare JSON object (no fence)', () => {
    const raw = '{"gaps":[{"description":"One gap"}]}';
    const result = parsePlanValidationOutput(raw);
    expect(result).not.toBeNull();
    expect(result!.gaps).toHaveLength(1);
    expect(result!.gaps[0].description).toBe('One gap');
  });

  it('parses JSON from generic code block (no json fence label)', () => {
    const raw = '```\n{"gaps":[{"description":"From generic block"}]}\n```';
    const result = parsePlanValidationOutput(raw);
    expect(result).not.toBeNull();
    expect(result!.gaps).toHaveLength(1);
    expect(result!.gaps[0].description).toBe('From generic block');
  });

  it('returns null for invalid JSON', () => {
    const raw = '```json\n{ gaps: [ ] }\n```';
    const result = parsePlanValidationOutput(raw);
    expect(result).toBeNull();
  });

  it('returns null when gaps item missing required description', () => {
    const raw = '```json\n{"gaps":[{"severity":"high"}]}\n```';
    const result = parsePlanValidationOutput(raw);
    expect(result).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(parsePlanValidationOutput('')).toBeNull();
  });

  it('returns null for text with no JSON block', () => {
    expect(parsePlanValidationOutput('No json here')).toBeNull();
  });

  it('returns null when braces are unbalanced (depth never returns to zero)', () => {
    expect(parsePlanValidationOutput('prefix {"gaps":[] unclosed')).toBeNull();
  });

  it('returns null when extracted string is invalid JSON (parse throws)', () => {
    const raw = '```json\n{ invalid json here }\n```';
    expect(parsePlanValidationOutput(raw)).toBeNull();
  });

  it('parses valid JSON with all optional gap fields (severity, category, suggestedFix)', () => {
    const raw = '{"gaps":[{"description":"Risk not addressed","severity":"high","category":"risk","suggestedFix":"Add risk section"}]}';
    const result = parsePlanValidationOutput(raw);
    expect(result).not.toBeNull();
    expect(result!.gaps).toHaveLength(1);
    expect(result!.gaps[0].description).toBe('Risk not addressed');
    expect(result!.gaps[0].severity).toBe('high');
    expect(result!.gaps[0].category).toBe('risk');
    expect(result!.gaps[0].suggestedFix).toBe('Add risk section');
  });
});
