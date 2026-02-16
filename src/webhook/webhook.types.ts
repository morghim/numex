/**
 * Webhook Types
 *
 * Minimal types for GitHub webhook request payloads and handler arguments.
 * Keep these separate from GraphQL/API types in `src/types/index.ts` — webhook
 * payloads have different shapes (e.g. optional fields, no `author`/`nodes`).
 * See docs/TYPE_SOURCES.md for when to use webhook vs GraphQL types.
 */

// ---------------------------------------------------------------------------
// Raw request body (parsed JSON from GitHub webhook POST)
// ---------------------------------------------------------------------------

/** Minimal shape of the parsed GitHub webhook request body (action, issue, comment, repository, etc.). */
export interface GitHubWebhookPayload {
  action?: string;
  issue?: {
    number: number;
    title?: string;
    body?: string;
    state?: string;
    [key: string]: unknown;
  };
  comment?: {
    body?: string;
    user?: { login?: string; [key: string]: unknown };
    [key: string]: unknown;
  };
  repository?: {
    full_name?: string;
    name?: string;
    owner?: { login?: string; [key: string]: unknown };
    [key: string]: unknown;
  };
  pull_request?: unknown;
  label?: { name?: string; [key: string]: unknown };
  review?: {
    body?: string;
    state?: string;
    user?: { login?: string; [key: string]: unknown };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// GitHub Webhook Payload Types (subset used by this app)
// ---------------------------------------------------------------------------

/** Minimal GitHub user representation from webhook payloads. */
export interface GitHubUser {
  id?: number;
  login?: string;
  type?: string;
  [key: string]: unknown;
}

/** Minimal GitHub issue representation from webhook payloads. */
export interface GitHubIssue {
  number: number;
  title?: string;
  body?: string | null;
  state?: string;
  pull_request?: { url?: string; html_url?: string } | null;
  user?: GitHubUser | null;
  labels?: Array<{ name: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

/** Minimal GitHub comment representation from webhook payloads. */
export interface GitHubComment {
  id?: number;
  body?: string;
  html_url?: string;
  user?: GitHubUser | null;
  [key: string]: unknown;
}

/** Minimal GitHub pull request representation from webhook payloads. */
export interface GitHubPullRequest {
  number: number;
  title: string;
  body?: string | null;
  state?: string;
  head?: { ref: string; sha: string; [key: string]: unknown };
  base?: { ref: string; sha: string; [key: string]: unknown };
  user?: GitHubUser | null;
  [key: string]: unknown;
}

/** Minimal GitHub review representation from webhook payloads. */
export interface GitHubReview {
  id?: number;
  body?: string | null;
  state?: string;
  user?: GitHubUser | null;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Command Types
// ---------------------------------------------------------------------------

export type MentionCommand =
  | '/review'
  | '/plan'
  | '/proceed-to-plan'
  | '/fix'
  | '/fix-pr'
  | '/implement'
  | '/impolement'
  | '/continue'
  | '/status'
  | '/rerun'
  | '/diff-summary'
  | '/tests'
  | '/check'
  | '/refactor'
  | '/lint'
  | '/build-and-fix'
  | '/security'
  | '/scope'
  | '/explain'
  | '/summarize'
  | '/closeout'
  | '/commit-push'
  | '/validate-implementation'
  | '/fix-validate'
  | '/help'
  | '/approve-plan'
  | '/reject-plan';

export type ParsedCommand = {
  command: Exclude<MentionCommand, '/impolement'>;
  force?: boolean;
  /** Internal: overridden key for /rerun */
  __commandKeyOverride?: string;
} | null;

export type CommandTargetType = 'issue' | 'pr';

export interface MentionCommandPayload {
  repo: string;
  issue: GitHubIssue;
  comment: GitHubComment;
  workspacePath?: string;
}
