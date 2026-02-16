/**
 * Unit tests for CLI approval helper
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { showPreviewSummary, confirmApproval } from '../approval.js';

describe('Approval helper', () => {
  const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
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
