/**
 * Shared types for the OpenCode GitHub Bridge
 *
 * These types describe GraphQL/API response shapes (e.g. from @octokit/graphql).
 * Do not use them for webhook request payloads — use `src/webhook/webhook.types.ts`
 * for minimal webhook payload types. See docs/TYPE_SOURCES.md for when to use which.
 */

export type SessionMapping = {
  [key: string]: {
    sessionId: string;
    repo: string;
    issueNum: number;
    snapshotWorkspacePath?: string; // Path to snapshot workspace (copy of repo)
    createdAt: string;
    lastUpdated: string;
  };
};

export type SessionInfo = {
  sessionId: string;
  repo: string;
  issueNum: number;
  snapshotWorkspacePath?: string;
  createdAt: string;
  lastUpdated: string;
};

export type GitHubAuthor = {
  login: string;
  name?: string;
};

export type GitHubComment = {
  id: string;
  databaseId: string;
  body: string;
  author: GitHubAuthor;
  createdAt: string;
};

export type GitHubReviewComment = GitHubComment & {
  path: string;
  line: number | null;
};

export type GitHubCommit = {
  oid: string;
  message: string;
  author: {
    name: string;
    email: string;
  };
};

export type GitHubFile = {
  path: string;
  additions: number;
  deletions: number;
  changeType: string;
};

export type GitHubReview = {
  id: string;
  databaseId: string;
  author: GitHubAuthor;
  body: string;
  state: string;
  submittedAt: string;
  comments: {
    nodes: GitHubReviewComment[];
  };
};

export type GitHubPullRequest = {
  title: string;
  body: string;
  author: GitHubAuthor;
  baseRefName: string;
  headRefName: string;
  headRefOid: string;
  createdAt: string;
  additions: number;
  deletions: number;
  state: string;
  baseRepository: {
    nameWithOwner: string;
  };
  headRepository: {
    nameWithOwner: string;
  };
  commits: {
    totalCount: number;
    nodes: Array<{
      commit: GitHubCommit;
    }>;
  };
  files: {
    nodes: GitHubFile[];
  };
  comments: {
    nodes: GitHubComment[];
  };
  reviews: {
    nodes: GitHubReview[];
  };
};

export type GitHubIssue = {
  title: string;
  body: string;
  author: GitHubAuthor;
  createdAt: string;
  state: string;
  comments: {
    nodes: GitHubComment[];
  };
};

export type PullRequestQueryResponse = {
  repository: {
    pullRequest: GitHubPullRequest;
  };
};

export type IssueQueryResponse = {
  repository: {
    issue: GitHubIssue;
  };
};
