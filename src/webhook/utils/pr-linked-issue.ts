/**
 * PR linked-issue helpers
 * Single place for "gh pr view" + parse linked issue + optional "gh issue view".
 */

import { execCommand } from '../../utils/shell.js';

const LINKED_ISSUE_REGEX = /(?:fixes|closes|resolves|issue)\s*#(\d+)/i;

/**
 * Parse PR body for a linked issue number (Fixes #123, Closes #456, etc.).
 */
export function getLinkedIssueNumberFromPRBody(prBody: string): number | null {
  const m = (prBody || '').match(LINKED_ISSUE_REGEX);
  return m ? parseInt(m[1], 10) : null;
}

export interface PRInfo {
  body: string;
  title: string;
  number: number;
  url?: string;
  headRefName?: string;
}

export interface LinkedIssueInfo {
  title: string;
  body: string;
  number: number;
  url?: string;
}

export interface PRAndLinkedIssueResult {
  pr: PRInfo;
  linkedIssueNumber: number | null;
  linkedIssue?: LinkedIssueInfo;
}

/**
 * Fetch PR details and, if the body links an issue, fetch that issue too.
 * Use this in command handlers that need PR + optional linked issue (fix, implement, continue, refactor).
 */
export async function getPRAndLinkedIssue(repo: string, prNumber: number, options?: { includeHeadRef?: boolean }): Promise<PRAndLinkedIssueResult> {
  const jsonFields = options?.includeHeadRef
    ? 'body,title,number,url,headRefName'
    : 'body,title,number,url';
  const prView = await execCommand(`gh pr view ${prNumber} --repo ${repo} --json ${jsonFields}`);
  const prInfo = JSON.parse(prView.stdout || '{}');
  const prBody = String(prInfo.body || '');
  const linkedIssueNumber = getLinkedIssueNumberFromPRBody(prBody);

  const pr: PRInfo = {
    body: prBody,
    title: String(prInfo.title ?? `PR #${prNumber}`),
    number: prNumber,
    url: prInfo.url,
    headRefName: prInfo.headRefName,
  };

  if (!linkedIssueNumber) {
    return { pr, linkedIssueNumber: null };
  }

  try {
    const issueView = await execCommand(`gh issue view ${linkedIssueNumber} --repo ${repo} --json title,body,number,url`);
    const issueInfo = JSON.parse(issueView.stdout || '{}');
    const linkedIssue: LinkedIssueInfo = {
      title: String(issueInfo.title ?? `Issue #${linkedIssueNumber}`),
      body: String(issueInfo.body ?? ''),
      number: linkedIssueNumber,
      url: issueInfo.url,
    };
    return { pr, linkedIssueNumber, linkedIssue };
  } catch {
    return { pr, linkedIssueNumber };
  }
}
