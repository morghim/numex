/**
 * Unit tests for CLI approval helper
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import inquirer from 'inquirer';
import {
  showPreviewSummary,
  confirmApproval,
  buildAddPreview,
  confirmMultiSelect,
} from '../approval.js';

vi.mock('inquirer');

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

    it('returns user choice when TTY and inquirer confirms', async () => {
      const stdin = process.stdin as NodeJS.ReadStream & { isTTY?: boolean };
      const stdout = process.stdout as NodeJS.WriteStream & { isTTY?: boolean };
      const origStdin = stdin.isTTY;
      const origStdout = stdout.isTTY;
      stdin.isTTY = true;
      stdout.isTTY = true;
      vi.mocked(inquirer.prompt).mockResolvedValueOnce({ approved: true });
      try {
        const result = await confirmApproval({ message: 'Proceed?' });
        expect(result).toBe(true);
        expect(inquirer.prompt).toHaveBeenCalled();
      } finally {
        stdin.isTTY = origStdin;
        stdout.isTTY = origStdout;
      }
    });

    it('returns false when TTY and user declines', async () => {
      const stdin = process.stdin as NodeJS.ReadStream & { isTTY?: boolean };
      const stdout = process.stdout as NodeJS.WriteStream & { isTTY?: boolean };
      const origStdin = stdin.isTTY;
      const origStdout = stdout.isTTY;
      stdin.isTTY = true;
      stdout.isTTY = true;
      vi.mocked(inquirer.prompt).mockResolvedValueOnce({ approved: false });
      try {
        const result = await confirmApproval({});
        expect(result).toBe(false);
      } finally {
        stdin.isTTY = origStdin;
        stdout.isTTY = origStdout;
      }
    });
  });

  describe('confirmMultiSelect', () => {
    const items = [
      { name: 'skill-a', description: 'Desc A' },
      { name: 'skill-b', description: 'Desc B longer than sixty chars here' },
    ];

    it('truncates description to 60 chars with ellipsis in choices', async () => {
      const longDesc = [
        { name: 'x', description: 'a'.repeat(80) },
      ];
      const stdin = process.stdin as NodeJS.ReadStream & { isTTY?: boolean };
      const stdout = process.stdout as NodeJS.WriteStream & { isTTY?: boolean };
      const origStdin = stdin.isTTY;
      const origStdout = stdout.isTTY;
      stdin.isTTY = true;
      stdout.isTTY = true;
      vi.mocked(inquirer.prompt).mockImplementation(async (questions: any) => {
        const q = Array.isArray(questions) ? questions[0] : questions;
        expect(q.choices?.[0]?.name).toContain('a'.repeat(60));
        expect(q.choices?.[0]?.name).toContain('...');
        return { selected: ['x'] };
      });
      try {
        const result = await confirmMultiSelect(longDesc, {});
        expect(result).toEqual(['x']);
      } finally {
        stdin.isTTY = origStdin;
        stdout.isTTY = origStdout;
      }
    });

    it('returns all names when selectAll is true', async () => {
      const result = await confirmMultiSelect(items, { selectAll: true });
      expect(result).toEqual(['skill-a', 'skill-b']);
    });

    it('returns all names when items is empty', async () => {
      const result = await confirmMultiSelect([], {});
      expect(result).toEqual([]);
    });

    it('returns [] when not TTY', async () => {
      const stdin = process.stdin as NodeJS.ReadStream & { isTTY?: boolean };
      const stdout = process.stdout as NodeJS.WriteStream & { isTTY?: boolean };
      const origStdin = stdin.isTTY;
      const origStdout = stdout.isTTY;
      stdin.isTTY = false;
      stdout.isTTY = false;
      try {
        const result = await confirmMultiSelect(items, {});
        expect(result).toEqual([]);
      } finally {
        stdin.isTTY = origStdin;
        stdout.isTTY = origStdout;
      }
    });

    it('returns selected names when TTY and user selects', async () => {
      const stdin = process.stdin as NodeJS.ReadStream & { isTTY?: boolean };
      const stdout = process.stdout as NodeJS.WriteStream & { isTTY?: boolean };
      const origStdin = stdin.isTTY;
      const origStdout = stdout.isTTY;
      stdin.isTTY = true;
      stdout.isTTY = true;
      vi.mocked(inquirer.prompt).mockResolvedValueOnce({ selected: ['skill-a'] });
      try {
        const result = await confirmMultiSelect(items, { message: 'Pick skills' });
        expect(result).toEqual(['skill-a']);
        expect(inquirer.prompt).toHaveBeenCalled();
      } finally {
        stdin.isTTY = origStdin;
        stdout.isTTY = origStdout;
      }
    });

    it('returns empty array when inquirer returns undefined selected', async () => {
      const stdin = process.stdin as NodeJS.ReadStream & { isTTY?: boolean };
      const stdout = process.stdout as NodeJS.WriteStream & { isTTY?: boolean };
      const origStdin = stdin.isTTY;
      const origStdout = stdout.isTTY;
      stdin.isTTY = true;
      stdout.isTTY = true;
      vi.mocked(inquirer.prompt).mockResolvedValueOnce({ selected: undefined } as {
        selected: string[];
      });
      try {
        const result = await confirmMultiSelect(items, {});
        expect(result).toEqual([]);
      } finally {
        stdin.isTTY = origStdin;
        stdout.isTTY = origStdout;
      }
    });
  });
});
