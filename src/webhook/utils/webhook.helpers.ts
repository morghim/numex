/**
 * Webhook Helpers
 * Shared utility functions used across webhook handlers
 */

import type { ParsedCommand, MentionCommand } from '../webhook.types.js';

/** HTML comment marker for command-run tracking (used in includes checks). */
export const COMMAND_RUN_MARKER = '<!-- numrh-saas:command-run -->';

/** Footer appended to bot comments for idempotency. */
export const COMMAND_RUN_FOOTER = `\n\n${COMMAND_RUN_MARKER}`;

/**
 * Ensure comment body ends with the command-run footer. Idempotent.
 */
export function commandRunComment(body: string): string {
  const trimmed = body.trimEnd();
  if (trimmed.endsWith(COMMAND_RUN_MARKER)) return body;
  return trimmed + COMMAND_RUN_FOOTER;
}

/**
 * Parse a mention command from a comment body.
 * Returns null if no valid command is found.
 */
export function parseMentionCommand(body: string | undefined | null): ParsedCommand {
  const text = (body || '').trim();
  if (!text) return null;

  // Must mention the bot explicitly
  if (!text.toLowerCase().includes('@numrh-saas')) return null;

  // Support one command per comment (first match wins)
  const m = text.match(
    /(^|\s)(\/help|\/review|\/plan|\/proceed-to-plan|\/approve-plan|\/reject-plan|\/fix-pr|\/fix|\/implement|\/impolement|\/continue|\/status|\/rerun|\/diff-summary|\/tests|\/check|\/refactor|\/lint|\/build-and-fix|\/security|\/scope|\/explain|\/summarize|\/closeout|\/commit-push|\/validate-implementation|\/fix-validate)(\s|$)/i
  );
  if (!m) return null;
  let cmd = m[2].toLowerCase() as MentionCommand;
  // Common typo alias
  if (cmd === '/impolement') cmd = '/implement';

  const force = /\bforce\b/i.test(text);
  return { command: cmd, force };
}

/**
 * Strip the bot mention, command token, and optional "force" from comment body.
 * Returns remaining text as extra instructions.
 */
export function stripMentionAndCommand(body: string): string {
  const text = (body || '').trim();
  let out = text.replace(/@numrh-saas/gi, '').trim();
  out = out.replace(
    /(^|\s)(\/help|\/review|\/plan|\/proceed-to-plan|\/approve-plan|\/reject-plan|\/fix-pr|\/fix|\/implement|\/impolement|\/continue|\/status|\/rerun|\/diff-summary|\/tests|\/check|\/refactor|\/lint|\/build-and-fix|\/security|\/scope|\/explain|\/summarize|\/closeout|\/commit-push|\/validate-implementation|\/fix-validate)(\s|$)/i,
    ' '
  );
  out = out.replace(/\bforce\b/i, ' ');
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Truncate text for GitHub comments (max 65535 chars, default 50000 for safety).
 */
export function truncateForGitHub(text: string, maxLength = 50000): string {
  const t = String(text || '').trim();
  if (t.length <= maxLength) return t;
  return `${t.slice(0, maxLength)}\n\n... (truncated, ${t.length - maxLength} more characters)`;
}

/**
 * Run a promise with a timeout.
 */
export async function runWithTimeout<T>(p: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let t: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    t = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    if (t) clearTimeout(t);
  }
}

/**
 * Check if a comment is from a bot user.
 */
export function isBotUser(comment: { user?: { login?: string; type?: string } | null }): boolean {
  const userLogin = comment?.user?.login || '';
  const userType = comment?.user?.type || '';
  return (
    userType === 'Bot' ||
    userLogin.includes('[bot]') ||
    userLogin.endsWith('[bot]') ||
    userLogin === 'github-actions[bot]' ||
    userLogin === 'dependabot[bot]'
  );
}

/**
 * Collect right-side line numbers from a unified diff patch.
 */
export function collectRightSideLinesFromPatch(patch: string): Set<number> {
  const out = new Set<number>();
  let newLine = 0;
  for (const raw of (patch || '').split('\n')) {
    if (raw.startsWith('@@')) {
      const m = raw.match(/\+(\d+)(?:,\d+)?/);
      if (m?.[1]) newLine = parseInt(m[1], 10);
      continue;
    }
    if (raw.startsWith('+++') || raw.startsWith('---') || raw.startsWith('diff ') || raw.startsWith('index ')) {
      continue;
    }
    if (raw.startsWith('+')) {
      out.add(newLine);
      newLine += 1;
      continue;
    }
    if (raw.startsWith(' ')) {
      out.add(newLine);
      newLine += 1;
      continue;
    }
    // '-' lines are old-side deletions; don't advance newLine
  }
  return out;
}

/**
 * Format comment with before/after code snippets.
 */
export function formatCommentWithCodeSnippets(
  description: string,
  beforeCode?: string,
  afterCode?: string,
  contextBefore: string[] = [],
  contextAfter: string[] = []
): string {
  const parts: string[] = [description];

  if (beforeCode || afterCode) {
    parts.push('\n\n**Code Change:**\n');

    if (beforeCode) {
      parts.push('**Before:**\n');
      parts.push('```typescript\n');
      if (contextBefore.length > 0) {
        parts.push(contextBefore.join('\n'));
        parts.push('\n');
      }
      parts.push(`- ${beforeCode}`);
      if (contextAfter.length > 0) {
        parts.push('\n');
        parts.push(contextAfter.join('\n'));
      }
      parts.push('\n```\n');
    }

    if (afterCode) {
      parts.push('**After (Suggested):**\n');
      parts.push('```typescript\n');
      if (contextBefore.length > 0) {
        parts.push(contextBefore.join('\n'));
        parts.push('\n');
      }
      parts.push(`+ ${afterCode}`);
      if (contextAfter.length > 0) {
        parts.push('\n');
        parts.push(contextAfter.join('\n'));
      }
      parts.push('\n```\n');
    }
  }

  return parts.join('');
}

/**
 * Format "already processed" response.
 */
export function formatAlreadyProcessed(run: { resultUrl: string | null; command: string; status: string }): string {
  const link = run.resultUrl ? `\n\nResult: ${run.resultUrl}` : '';
  return commandRunComment(`ℹ️ **Already processed**\n\nCommand: \`${run.command}\`\nStatus: \`${run.status}\`${link}`);
}

/**
 * Format "processing" response.
 */
export function formatProcessing(run: { command: string }): string {
  return commandRunComment(`⏳ **Processing**\n\nCommand: \`${run.command}\``);
}

/**
 * Format "status" response showing recent commands.
 */
export function formatStatus(runs: Array<{ command: string; status: string; resultUrl?: string | null; createdAt?: string }>): string {
  if (!runs.length) {
    return commandRunComment('ℹ️ **Status**\n\nNo command history found for this target.');
  }
  const lines = runs.slice(0, 5).map((r) => {
    const link = r.resultUrl ? ` — ${r.resultUrl}` : '';
    const when = r.createdAt ? ` (${r.createdAt})` : '';
    return `- \`${r.command}\`: **${r.status}**${when}${link}`;
  });
  return commandRunComment(`ℹ️ **Status**\n\nRecent commands:\n${lines.join('\n')}`);
}

/**
 * Format "help" response showing all available commands and usage.
 */
export function formatHelp(): string {
  const helpText = [
    '## 🤖 Available Commands',
    '',
    '| Command | Description | Works on |',
    '|---------|-------------|----------|',
    '| `/help` | Show this help message | Issue, PR |',
    '| `/implement` | Implement the issue (starts agent workflow) | Issue, PR |',
    '| `/continue` | Continue previous work (starts agent workflow) | Issue, PR |',
    '| `/plan` | Generate an implementation plan | Issue |',
    '| `/proceed-to-plan` | After discussion: proceed to planning (same as /plan) | Issue |',
    '| `/review` | Review the pull request code | PR |',
    '| `/fix` | Fix issues found in the code | Issue |',
    '| `/fix-pr` | Fix issues in the pull request | PR |',
    '| `/check` / `/tests` | Run tests and checks | Issue, PR |',
    '| `/lint` | Run linter checks | Issue, PR |',
    '| `/build-and-fix` | Build and auto-fix errors | Issue, PR |',
    '| `/refactor` | Refactor code based on instructions | Issue, PR |',
    '| `/diff-summary` | Summarize PR diff changes | PR |',
    '| `/security` | Run security analysis | Issue, PR |',
    '| `/scope` | Analyze scope of changes | Issue, PR |',
    '| `/explain` | Explain the code/issue | Issue, PR |',
    '| `/summarize` | Summarize the issue/PR | Issue, PR |',
    '| `/commit-push` | Commit and push workspace changes | Issue, PR |',
    '| `/validate-implementation` | Check if implementation covers issue requirements | Issue, PR |',
    '| `/fix-validate` | Fix gaps from last /validate-implementation (run validate first) | Issue, PR |',
    '| `/status` | Show recent command history | Issue, PR |',
    '| `/rerun` | Re-run the last command | Issue, PR |',
    '',
    '### Usage',
    '',
    '```',
    '@numrh-saas /command [extra instructions]',
    '@numrh-saas /command force    # Force re-run even if already processed',
    '```',
  ].join('\n');
  return commandRunComment(helpText);
}
