#!/usr/bin/env tsx
/**
 * OpenCode GitHub Bridge CLI
 * Main entry point for CLI commands
 */

import { Command } from 'commander';
import { registerProjectCommands } from './commands/project.commands';
import { registerTaskCommands } from './commands/task.commands';
import { registerAgentCommands } from './commands/agent.commands';
import { registerSyncCommands } from './commands/sync.commands';
import { registerWorkflowCommands } from './commands/workflow.commands';
import { registerKBCommands } from './commands/kb.commands';
import { registerSystemCommands } from './commands/system.commands';
import { registerWorkspaceCommands } from './commands/workspace.commands';
import { registerBacklogCommands } from './commands/backlog.commands';
import { registerStatusCommands } from './commands/status.commands';
import { registerSkillCommands } from './commands/skill.commands';
import { registerMetricsCommands } from './commands/metrics.commands';
import { formatError } from './utils/output';

const program = new Command();

program
  .name('opencode-bridge')
  .description('OpenCode GitHub Bridge - AI Development Platform CLI')
  .version('1.0.0');

// Register all command groups
registerProjectCommands(program);
registerTaskCommands(program);
registerAgentCommands(program);
registerSyncCommands(program);
registerWorkflowCommands(program);
registerKBCommands(program);
registerSystemCommands(program);
registerWorkspaceCommands(program);
registerBacklogCommands(program);
registerStatusCommands(program);
registerSkillCommands(program);
registerMetricsCommands(program);

// Global error handler
program.configureOutput({
  writeErr: (str) => {
    formatError(str.trim());
  },
});

// Parse arguments
program.parse(process.argv);

// If no command provided, show help
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
