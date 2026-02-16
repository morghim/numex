/**
 * Unit tests for CLI approval helper
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { showPreviewSummary, confirmApproval, buildAddPreview } from '../approval.js';

describe('Approval helper', () => {
  let consoleSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  describe('buildAddPreview', () => {
    it('returns name, source, and description with default truncation', () => {
      const out = buildAddPreview('my-skill', 'https://x.com/s.md', 'Short desc');
      expect(out).toContain('Name: my-skill');
      expect(out).toContain('Source: https://x.com/s.md');
      expect(out).toContain('Description: Short desc');
    });

    it('truncates long description and appends ...', () => {
      const long = 'a'.repeat(150);
      const out = buildAddPreview('x', 'http://u', long, 120);
      expect(out).toContain('Description: ' + 'a'.repeat(120) + '...');
    });
  });

  describe('showPreviewSummary', () => {
    it('logs summary when no title', () => {
      showPreviewSummary('Name: foo\nSource: http://x.com');
      expect(consoleSpy).toHaveBeenCalled();
    });

    it('accepts optional title', () => {
      showPreviewSummary('Summary', 'Skill to add');
      expect(consoleSpy).toHaveBeenCalled();
    });
  });

  describe('confirmApproval', () => {
    it('returns false when dryRun is true', async () => {
      const result = await confirmApproval({ dryRun: true });
      expect(result).toBe(false);
    });

    it('returns true when yes is true', async () => {
      const result = await confirmApproval({ yes: true });
      expect(result).toBe(true);
    });

    it('returns false when not TTY and not yes', async () => {
      const stdin = process.stdin as NodeJS.ReadStream & { isTTY?: boolean };
      const stdout = process.stdout as NodeJS.WriteStream & { isTTY?: boolean };
      const origStdin = stdin.isTTY;
      const origStdout = stdout.isTTY;
      stdin.isTTY = false;
      stdout.isTTY = false;
      try {
        const result = await confirmApproval({});
        expect(result).toBe(false);
      } finally {
        stdin.isTTY = origStdin;
        stdout.isTTY = origStdout;
      }
    });
  });
});
