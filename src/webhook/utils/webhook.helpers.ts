/**
 * Webhook Helpers
 * Shared utility functions used across webhook handlers
 */

import type { ParsedCommand, MentionCommand } from '../webhook.types.js';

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
    /(^|\s)(\/review|\/plan|\/fix-pr|\/fix|\/implement|\/impolement|\/continue|\/status|\/rerun|\/diff-summary|\/tests|\/check|\/refactor|\/lint|\/build-and-fix|\/security|\/scope|\/explain|\/summarize|\/closeout|\/commit-push)(\s|$)/i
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
    /(^|\s)(\/review|\/plan|\/fix-pr|\/fix|\/implement|\/impolement|\/continue|\/status|\/rerun|\/diff-summary|\/tests|\/check|\/refactor|\/lint|\/build-and-fix|\/security|\/scope|\/explain|\/summarize|\/closeout|\/commit-push)(\s|$)/i,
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
export function isBotUser(comment: any): boolean {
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
  return `ℹ️ **Already processed**\n\nCommand: \`${run.command}\`\nStatus: \`${run.status}\`${link}\n\n<!-- numrh-saas:command-run -->`;
}

/**
 * Format "processing" response.
 */
export function formatProcessing(run: { command: string }): string {
  return `⏳ **Processing**\n\nCommand: \`${run.command}\`\n\n<!-- numrh-saas:command-run -->`;
}

/**
 * Format "status" response showing recent commands.
 */
export function formatStatus(runs: Array<{ command: string; status: string; resultUrl?: string | null; createdAt?: string }>): string {
  if (!runs.length) {
    return `ℹ️ **Status**\n\nNo command history found for this target.\n\n<!-- numrh-saas:command-run -->`;
  }
  const lines = runs.slice(0, 5).map((r) => {
    const link = r.resultUrl ? ` — ${r.resultUrl}` : '';
    const when = r.createdAt ? ` (${r.createdAt})` : '';
    return `- \`${r.command}\`: **${r.status}**${when}${link}`;
  });
  return `ℹ️ **Status**\n\nRecent commands:\n${lines.join('\n')}\n\n<!-- numrh-saas:command-run -->`;
}
