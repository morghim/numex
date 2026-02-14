/**
 * Unit tests for webhook.helpers (Issue #83: parsing/help with plugin commands)
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import { registerCommand } from '../../command-registry.js';
import { parseMentionCommand, formatHelp, stripMentionAndCommand } from '../webhook.helpers.js';

// Ensure built-ins are registered so listCommands() returns them when helpers run
import '../../handlers/commands/index.js'; // side effect: registerBuiltInCommands

describe('webhook.helpers', () => {
  const noop = vi.fn().mockResolvedValue(undefined);

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('parseMentionCommand', () => {
    it('returns null for empty or no bot mention', () => {
      expect(parseMentionCommand('')).toBeNull();
      expect(parseMentionCommand(null)).toBeNull();
      expect(parseMentionCommand('  ')).toBeNull();
      expect(parseMentionCommand('/plan')).toBeNull();
      expect(parseMentionCommand('hello @other /plan')).toBeNull();
    });

    it('parses built-in command', () => {
      const r = parseMentionCommand('@numrh-saas /plan');
      expect(r).not.toBeNull();
      expect(r!.command).toBe('/plan');
      expect(r!.force).toBe(false);
    });

    it('parses with force', () => {
      const r = parseMentionCommand('@numrh-saas /review force');
      expect(r).not.toBeNull();
      expect(r!.command).toBe('/review');
      expect(r!.force).toBe(true);
    });

    it('parses plugin command when registered', () => {
      registerCommand('/my-plugin', noop, { description: 'My plugin', worksOn: 'Issue' });
      try {
        const r = parseMentionCommand('@numrh-saas /my-plugin');
        expect(r).not.toBeNull();
        expect(r!.command).toBe('/my-plugin');
      } finally {
        // Registry is global; cannot easily unregister. Other tests still see /my-plugin.
      }
    });

    it('normalizes /impolement to /implement', () => {
      const r = parseMentionCommand('@numrh-saas /impolement');
      expect(r).not.toBeNull();
      expect(r!.command).toBe('/implement');
    });
  });

  describe('formatHelp', () => {
    it('includes built-in commands', () => {
      const help = formatHelp();
      expect(help).toContain('## 🤖 Available Commands');
      expect(help).toContain('| `/help` |');
      expect(help).toContain('| `/plan` |');
      expect(help).toContain('| `/review` |');
      expect(help).toContain('@numrh-saas /command');
    });

    it('includes plugin command when registered', () => {
      registerCommand('/help-plugin', noop, { description: 'Plugin help', worksOn: 'PR' });
      const help = formatHelp();
      expect(help).toContain('`/help-plugin`');
      expect(help).toContain('Plugin help');
      expect(help).toContain('PR');
    });
  });

  describe('stripMentionAndCommand', () => {
    it('strips bot mention and built-in command', () => {
      const out = stripMentionAndCommand('@numrh-saas /plan do something');
      expect(out).toBe('do something');
    });

    it('strips force', () => {
      const out = stripMentionAndCommand('@numrh-saas /review force');
      expect(out).toBe('');
    });
  });
});
