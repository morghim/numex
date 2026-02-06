/**
 * Webhook Types
 * Shared types for webhook handlers
 */

export type MentionCommand =
  | '/review'
  | '/plan'
  | '/fix'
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
  | '/commit-push';

export type ParsedCommand = {
  command: Exclude<MentionCommand, '/impolement'>;
  force?: boolean;
  /** Internal: overridden key for /rerun */
  __commandKeyOverride?: string;
} | null;

export type CommandTargetType = 'issue' | 'pr';

export interface MentionCommandPayload {
  repo: string;
  issue: any;
  comment: any;
  workspacePath?: string;
}
