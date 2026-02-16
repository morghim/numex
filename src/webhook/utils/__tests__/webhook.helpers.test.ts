/**
 * Unit tests for webhook helpers: trigger parsing (parseMentionCommand, stripMentionAndCommand).
 * Covers /proceed-to-plan, /plan, /approve-plan, /reject-plan and other commands.
 */
import { describe, it, expect } from 'vitest';
import { parseMentionCommand, stripMentionAndCommand } from '../webhook.helpers.js';

describe('parseMentionCommand', () => {
  it('returns null when body is empty or undefined', () => {
    expect(parseMentionCommand('')).toBeNull();
    expect(parseMentionCommand(undefined)).toBeNull();
    expect(parseMentionCommand(null)).toBeNull();
    expect(parseMentionCommand('   ')).toBeNull();
  });

  it('returns null when @numrh-saas is not mentioned', () => {
    expect(parseMentionCommand('/plan')).toBeNull();
    expect(parseMentionCommand('Please run /plan')).toBeNull();
  });

  it('parses /proceed-to-plan when bot is mentioned', () => {
    const r = parseMentionCommand('@numrh-saas /proceed-to-plan');
    expect(r).toEqual({ command: '/proceed-to-plan', force: false });
  });

  it('parses /plan when bot is mentioned', () => {
    const r = parseMentionCommand('@numrh-saas /plan');
    expect(r).toEqual({ command: '/plan', force: false });
  });

  it('parses /approve-plan and /reject-plan', () => {
    expect(parseMentionCommand('@numrh-saas /approve-plan')).toEqual({
      command: '/approve-plan',
      force: false,
    });
    expect(parseMentionCommand('@numrh-saas /reject-plan')).toEqual({
      command: '/reject-plan',
      force: false,
    });
  });

  it('parses command with extra text (first match wins)', () => {
    const r = parseMentionCommand('@numrh-saas /proceed-to-plan focus on API');
    expect(r).toEqual({ command: '/proceed-to-plan', force: false });
  });

  it('detects force when "force" appears in body', () => {
    const r = parseMentionCommand('@numrh-saas /plan force');
    expect(r).toEqual({ command: '/plan', force: true });
  });

  it('parses /review and /implement', () => {
    expect(parseMentionCommand('@numrh-saas /review')).toEqual({
      command: '/review',
      force: false,
    });
    expect(parseMentionCommand('@numrh-saas /implement')).toEqual({
      command: '/implement',
      force: false,
    });
  });

  it('is case-insensitive for bot mention and command', () => {
    expect(parseMentionCommand('@NUMRH-SAAS /PROCEED-TO-PLAN')).toEqual({
      command: '/proceed-to-plan',
      force: false,
    });
  });
});

describe('stripMentionAndCommand', () => {
  it('strips @numrh-saas and command, returns remainder', () => {
    expect(stripMentionAndCommand('@numrh-saas /proceed-to-plan')).toBe('');
    expect(stripMentionAndCommand('@numrh-saas /proceed-to-plan focus on DB')).toBe('focus on DB');
    expect(stripMentionAndCommand('@numrh-saas /plan')).toBe('');
    expect(stripMentionAndCommand('@numrh-saas /approve-plan looks good')).toBe('looks good');
  });

  it('strips force keyword', () => {
    expect(stripMentionAndCommand('@numrh-saas /plan force')).toBe('');
    expect(stripMentionAndCommand('@numrh-saas /plan force rebuild')).toBe('rebuild');
  });

  it('normalizes whitespace', () => {
    expect(stripMentionAndCommand('@numrh-saas  /proceed-to-plan   extra')).toBe('extra');
  });
});
