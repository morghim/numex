/**
 * Command Handlers Index
 * Re-exports all individual command handlers and registers them with the command registry (Issue #83).
 */

import { registerCommand } from '../../command-registry.js';

export type { CmdContext } from './types.js';

export { handlePlanCommand } from './plan.command.js';
export { handleContinueCommand } from './continue.command.js';
export { handleImplementCommand } from './implement.command.js';
export { handleReviewCommand } from './review.command.js';
export { handleDiffSummaryCommand } from './diff-summary.command.js';
export { handleCheckTestsCommand } from './check-tests.command.js';
export { handleRefactorCommand } from './refactor.command.js';
export { handleLintCommand } from './lint.command.js';
export { handleBuildAndFixCommand } from './build-and-fix.command.js';
export { handleSecurityCommand } from './security.command.js';
export { handleAgentNLCommand } from './agent-nl.command.js';
export { handleFixCommand } from './fix.command.js';
export { handleFixPRCommand } from './fix-pr.command.js';
export { handleCommitPushCommand } from './commit-push.command.js';

import { handlePlanCommand } from './plan.command.js';
import { handleContinueCommand } from './continue.command.js';
import { handleImplementCommand } from './implement.command.js';
import { handleReviewCommand } from './review.command.js';
import { handleDiffSummaryCommand } from './diff-summary.command.js';
import { handleCheckTestsCommand } from './check-tests.command.js';
import { handleRefactorCommand } from './refactor.command.js';
import { handleLintCommand } from './lint.command.js';
import { handleBuildAndFixCommand } from './build-and-fix.command.js';
import { handleSecurityCommand } from './security.command.js';
import { handleAgentNLCommand } from './agent-nl.command.js';
import { handleFixCommand } from './fix.command.js';
import { handleFixPRCommand } from './fix-pr.command.js';
import { handleCommitPushCommand } from './commit-push.command.js';

/** Register all built-in commands with the registry. Call once at app load. */
export function registerBuiltInCommands(): void {
  registerCommand('/plan', handlePlanCommand);
  registerCommand('/continue', handleContinueCommand);
  registerCommand('/implement', handleImplementCommand);
  registerCommand('/review', handleReviewCommand);
  registerCommand('/diff-summary', handleDiffSummaryCommand);
  registerCommand('/check', (ctx) => handleCheckTestsCommand({ ...ctx, command: ctx.command ?? '/check' }));
  registerCommand('/tests', (ctx) => handleCheckTestsCommand({ ...ctx, command: '/tests' }));
  registerCommand('/refactor', handleRefactorCommand);
  registerCommand('/lint', handleLintCommand);
  registerCommand('/build-and-fix', handleBuildAndFixCommand);
  registerCommand('/security', handleSecurityCommand);
  registerCommand('/scope', (ctx) => handleAgentNLCommand({ ...ctx, command: '/scope' }));
  registerCommand('/explain', (ctx) => handleAgentNLCommand({ ...ctx, command: '/explain' }));
  registerCommand('/summarize', (ctx) => handleAgentNLCommand({ ...ctx, command: '/summarize' }));
  registerCommand('/closeout', (ctx) => handleAgentNLCommand({ ...ctx, command: '/closeout' }));
  registerCommand('/fix', handleFixCommand);
  registerCommand('/fix-pr', handleFixPRCommand);
  registerCommand('/commit-push', handleCommitPushCommand);
  // /help, /status, /rerun are handled specially in mention-command.handler; register so parsing & help include them
  registerCommand('/help', async () => {});
  registerCommand('/status', async () => {});
  registerCommand('/rerun', async () => {});
}

registerBuiltInCommands();
