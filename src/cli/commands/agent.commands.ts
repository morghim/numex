/**
 * Agent CLI Commands
 * Registration only; subcommands live in agent-*.commands.ts
 */

import { Command } from 'commander';
import { registerAgentListCommands } from './agent-list.commands.js';
import { registerAgentLifecycleCommands } from './agent-lifecycle.commands.js';
import { registerAgentMcpCommands } from './agent-mcp.commands.js';
import { registerAgentAskCommands } from './agent-ask.commands.js';
import { registerAgentCreateCommands } from './agent-create.commands.js';
import { registerAgentWorkflowCommands } from './agent-workflow.commands.js';
import { registerAgentDefaultsCommands } from './agent-defaults.commands.js';

export function registerAgentCommands(program: Command): void {
  const agentCmd = program
    .command('agent')
    .description('Manage agents')
    .alias('a');

  registerAgentListCommands(agentCmd);
  registerAgentLifecycleCommands(agentCmd);
  registerAgentMcpCommands(agentCmd);
  registerAgentAskCommands(agentCmd);
  registerAgentCreateCommands(agentCmd);
  registerAgentWorkflowCommands(agentCmd);
  registerAgentDefaultsCommands(agentCmd);
}
