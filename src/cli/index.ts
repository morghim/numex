#!/usr/bin/env node
/**
 * Numex CLI
 * Standalone CLI for planning, agents, workflows, and GitHub integration.
 * Also available as: opencode-bridge (legacy bin name)
 */

import { Command } from 'commander';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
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

const __dirname = dirname(fileURLToPath(import.meta.url));
// From dist/src/cli/index.js: go up to repo root for package.json
const packagePath = join(__dirname, '..', '..', '..', 'package.json');
let cliVersion = '1.0.0';
try {
  const pkg = JSON.parse(readFileSync(packagePath, 'utf-8'));
  cliVersion = pkg.version ?? cliVersion;
} catch {
  // ignore
}

const program = new Command();

program
  .name('numex')
  .description('Numex - AI Development Platform CLI (planning, agents, workflows, GitHub integration)')
  .version(cliVersion);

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
