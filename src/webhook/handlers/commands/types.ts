/**
 * Shared types for individual command handlers.
 */

export interface CmdContext {
  repo: string;
  issueNum: number;
  workspacePath: string;
  isPR: boolean;
  commandKey: string;
  comment?: any;
  issue?: any;
  providedWorkspacePath?: string;
  command?: string;
}
