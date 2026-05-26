/**
 * Command Handler Registry (Factory)
 * Maps command string to handler so the dispatcher can resolve by lookup instead of a switch.
 */

import type { CmdContext } from './types.js';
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
import { handleValidateImplementationCommand } from './validate-implementation.command.js';
import { handleFixValidateCommand } from './fix-validate.command.js';
import { handleCommitPushCommand } from './commit-push.command.js';

export type CommandHandler = (ctx: CmdContext & { command?: string; providedWorkspacePath?: string }) => Promise<void>;

export class CommandHandlerRegistry {
  private handlers = new Map<string, CommandHandler>();

  register(command: string, handler: CommandHandler): void {
    this.handlers.set(command, handler);
  }

  getHandler(command: string): CommandHandler | undefined {
    return this.handlers.get(command);
  }

  hasHandler(command: string): boolean {
    return this.handlers.has(command);
  }

  async handle(command: string, ctx: CmdContext & { command?: string; providedWorkspacePath?: string }): Promise<void> {
    const handler = this.getHandler(command);
    if (!handler) return;
    await handler(ctx);
  }
}

function createCommandRegistry(): CommandHandlerRegistry {
  const registry = new CommandHandlerRegistry();

  registry.register('/plan', (ctx) => handlePlanCommand({ ...ctx, command: ctx.command ?? '/plan' }));
  registry.register('/proceed-to-plan', (ctx) => handlePlanCommand({ ...ctx, command: ctx.command ?? '/proceed-to-plan' }));
  registry.register('/continue', handleContinueCommand);
  registry.register('/implement', handleImplementCommand);
  registry.register('/review', handleReviewCommand);
  registry.register('/diff-summary', handleDiffSummaryCommand);
  registry.register('/check', (ctx) => handleCheckTestsCommand({ ...ctx, command: ctx.command ?? '/check' }));
  registry.register('/tests', (ctx) => handleCheckTestsCommand({ ...ctx, command: ctx.command ?? '/tests' }));
  registry.register('/refactor', handleRefactorCommand);
  registry.register('/lint', handleLintCommand);
  registry.register('/build-and-fix', handleBuildAndFixCommand);
  registry.register('/security', handleSecurityCommand);
  registry.register('/scope', (ctx) => handleAgentNLCommand({ ...ctx, command: ctx.command ?? '/scope' }));
  registry.register('/explain', (ctx) => handleAgentNLCommand({ ...ctx, command: ctx.command ?? '/explain' }));
  registry.register('/summarize', (ctx) => handleAgentNLCommand({ ...ctx, command: ctx.command ?? '/summarize' }));
  registry.register('/closeout', (ctx) => handleAgentNLCommand({ ...ctx, command: ctx.command ?? '/closeout' }));
  registry.register('/fix', handleFixCommand);
  registry.register('/fix-pr', handleFixPRCommand);
  registry.register('/validate-implementation', handleValidateImplementationCommand);
  registry.register('/fix-validate', handleFixValidateCommand);
  registry.register('/commit-push', handleCommitPushCommand);

  return registry;
}

export const commandHandlerRegistry = createCommandRegistry();
