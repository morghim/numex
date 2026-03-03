#!/usr/bin/env tsx
/**
 * OpenCode GitHub Bridge CLI
 * Main entry point for CLI commands
 */

import { Command } from 'commander';
import { registerProjectCommands } from './commands/project.commands.js';
import { registerTaskCommands } from './commands/task.commands.js';
import { registerAgentCommands } from './commands/agent.commands.js';
import { registerSyncCommands } from './commands/sync.commands.js';
import { registerWorkflowCommands } from './commands/workflow.commands.js';
import { registerKBCommands } from './commands/kb.commands.js';
import { registerSystemCommands } from './commands/system.commands.js';
import { registerWorkspaceCommands } from './commands/workspace.commands.js';
import { registerBacklogCommands } from './commands/backlog.commands.js';
import { registerBacklogProcessorCommands } from './commands/backlog-processor.commands.js';
import { registerStatusCommands } from './commands/status.commands.js';
import { registerSessionCommands } from './commands/session.commands.js';
import { registerSkillCommands } from './commands/skill.commands.js';
import { registerCursurCommands } from './commands/cursur.commands.js';
import { registerMetricsCommands } from './commands/metrics.commands.js';
import { registerLearningCommands } from './commands/learning.commands.js';
import { registerDiscussCommands } from './commands/discuss.commands.js';
import { registerDesignCommands } from './commands/design.commands.js';
import { formatError } from './utils/output.js';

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
registerBacklogProcessorCommands(program);
registerStatusCommands(program);
registerSessionCommands(program);
registerSkillCommands(program);
registerCursurCommands(program);
registerMetricsCommands(program);
registerLearningCommands(program);
registerDiscussCommands(program);
registerDesignCommands(program);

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
