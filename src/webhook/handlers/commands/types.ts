/**
 * Shared types for individual command handlers.
 */

import type { GitHubComment, GitHubIssue } from '../../webhook.types.js';

export interface CmdContext {
  repo: string;
  issueNum: number;
  workspacePath: string;
  isPR: boolean;
  commandKey: string;
  comment?: GitHubComment;
  issue?: GitHubIssue;
  providedWorkspacePath?: string;
  command?: string;
}
