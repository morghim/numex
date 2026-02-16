/**
 * Shared types and helpers for GitHub service modules
 */

export interface PullRequestInfo {
  number: number;
  url: string;
  title: string;
}

export interface PullRequestDetails extends PullRequestInfo {
  headRefName: string;
  baseRefName?: string;
}

/**
 * Build HTTPS remote URL for a GitHub repo, optionally with token for auth.
 */
export function buildGitRemoteUrl(repo: string, token?: string | null): string {
  if (token && token.trim()) {
    return `https://${token.trim()}@github.com/${repo}.git`;
  }
  return `https://github.com/${repo}.git`;
}
