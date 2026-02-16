/**
 * Shared CLI approval helper
 * Preview summary + confirm before writing; supports --yes and --dry-run.
 */

import inquirer from 'inquirer';
import { formatSection, formatInfo, formatWarning } from './output.js';

export interface ApprovalOptions {
  /** Auto-approve without prompting (e.g. --yes) */
  yes?: boolean;
  /** If true, do not write; show preview and report dry run */
  dryRun?: boolean;
  /** Prompt message when interactive */
  message?: string;
  /** Optional title for the preview section */
  previewTitle?: string;
}

const DEFAULT_PREVIEW_DESC_LEN = 120;

/**
 * Build preview text for "add from remote" flows (skill add, rule add).
 */
export function buildAddPreview(
  name: string,
  sourceUrl: string,
  description: string,
  maxDescLen = DEFAULT_PREVIEW_DESC_LEN
): string {
  const truncated =
    description.length > maxDescLen ? description.substring(0, maxDescLen) + '...' : description;
  return `Name: ${name}\nSource: ${sourceUrl}\nDescription: ${truncated}`;
}

/**
 * Show a preview summary to the user.
 */
export function showPreviewSummary(summary: string, title?: string): void {
  if (title) {
    formatSection(title);
  }
  console.log(summary);
  console.log('');
}

/**
 * Confirm approval: when to actually write.
 * - If dryRun: prints dry-run message and returns false (caller should not write).
 * - If yes: returns true (caller may write).
 * - If TTY: prompts with inquirer confirm; returns user choice.
 * - If !TTY and !yes: returns false and does not write.
 */
export async function confirmApproval(options: ApprovalOptions): Promise<boolean> {
  const { yes = false, dryRun = false, message = 'Add to workspace?', previewTitle: _previewTitle } = options;

  if (dryRun) {
    formatInfo('Dry run: no files will be written.');
    return false;
  }

  if (yes) {
    return true;
  }

  const isTty = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  if (!isTty) {
    formatWarning('Non-interactive terminal; use --yes to add without prompting.');
    return false;
  }

  const { approved } = await inquirer.prompt<{ approved: boolean }>([
    {
      type: 'confirm',
      name: 'approved',
      message,
      default: false,
    },
  ]);

  return approved;
}
