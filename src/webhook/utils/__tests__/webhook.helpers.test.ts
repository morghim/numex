/**
 * Unit tests for webhook helpers (parser, strip, etc.)
 */

import { describe, it, expect } from 'vitest';
import { parseMentionCommand, stripMentionAndCommand } from '../webhook.helpers.js';

describe('parseMentionCommand', () => {
  it('should return null when body is empty or null', () => {
    expect(parseMentionCommand('')).toBeNull();
    expect(parseMentionCommand(null)).toBeNull();
    expect(parseMentionCommand(undefined)).toBeNull();
  });

  it('should return null when bot is not mentioned', () => {
    expect(parseMentionCommand('/validate-implementation')).toBeNull();
    expect(parseMentionCommand('Please run /fix-validate')).toBeNull();
  });

  it('should recognize /validate-implementation when bot is mentioned', () => {
    const r = parseMentionCommand('@numrh-saas /validate-implementation');
    expect(r).not.toBeNull();
    expect(r!.command).toBe('/validate-implementation');
    expect(r!.force).toBe(false);
  });

  it('should recognize /fix-validate when bot is mentioned', () => {
    const r = parseMentionCommand('@numrh-saas /fix-validate');
    expect(r).not.toBeNull();
    expect(r!.command).toBe('/fix-validate');
    expect(r!.force).toBe(false);
  });

  it('should recognize commands with surrounding text', () => {
    const r1 = parseMentionCommand('Hi @numrh-saas /validate-implementation thanks');
    expect(r1?.command).toBe('/validate-implementation');
    const r2 = parseMentionCommand('Please @numrh-saas /fix-validate');
    expect(r2?.command).toBe('/fix-validate');
  });

  it('should detect force flag', () => {
    const r = parseMentionCommand('@numrh-saas /validate-implementation force');
    expect(r?.command).toBe('/validate-implementation');
    expect(r?.force).toBe(true);
  });
});

describe('stripMentionAndCommand', () => {
  it('should strip /validate-implementation and bot mention', () => {
    const out = stripMentionAndCommand('@numrh-saas /validate-implementation');
    expect(out).toBe('');
  });

  it('should strip /fix-validate and leave extra text', () => {
    const out = stripMentionAndCommand('@numrh-saas /fix-validate focus on tests');
    expect(out).toContain('focus on tests');
  });
});
