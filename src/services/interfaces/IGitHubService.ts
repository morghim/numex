/**
 * GitHub Service Interface
 * Contract for GitHub API interactions.
 */

export interface IGitHubService {
  /** Post a comment on an issue or PR */
  postComment(repo: string, issueNum: number, body: string): Promise<void>;

  /** Post an error comment */
  postErrorComment(repo: string, issueNum: number, error: Error): Promise<void>;

  /** Post a comment on a PR */
  postPRComment(repo: string, prNumber: number, body: string): Promise<void>;

  /** Create a draft pull request from workspace changes */
  createDraftPullRequest(
    repo: string,
    issueNum: number,
    workspacePath: string,
    options?: { title?: string; commitMessage?: string }
  ): Promise<{ number: number; url: string } | null>;

  /** Update an existing PR from workspace */
  updatePullRequestFromWorkspace(
    repo: string,
    prNumber: number,
    workspacePath: string,
    commitMessage: string
  ): Promise<{ url?: string } | null>;

  /** Submit a REQUEST_CHANGES review */
  submitRequestChangesReview(
    repo: string,
    prNumber: number,
    body: string,
    comments: Array<{ path: string; body: string; line?: number; side?: string }>
  ): Promise<{ url: string }>;

  /** Heuristic: should a PR be auto-created based on response and comment? */
  shouldCreatePR(responseText: string, commentBody: string): boolean;
}
