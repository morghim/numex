/**
 * Agent CLI: enable, disable
 */

import type { Command } from 'commander';
import { agentService } from '../../services/agent.service.js';
import { formatError, formatSuccess } from '../utils/output.js';
import { selectProject, selectAgent } from '../utils/prompts.js';

export function registerAgentLifecycleCommands(agentCmd: Command): void {
  agentCmd
    .command('enable')
    .description('Enable an agent')
    .argument('[agent-id]', 'Agent ID')
    .option('--workspace <path>', 'Workspace path')
    .action(async (agentId: string | undefined, options: { workspace?: string }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        if (!agentId) {
          const agents = await agentService.getAgents(workspacePath, false);
          const selectedId = await selectAgent(workspacePath, agents);
          if (selectedId) agentId = selectedId;
        }

        if (!agentId) {
          formatError('No agent selected');
          process.exit(1);
        }

        await agentService.setAgentEnabled(workspacePath, agentId, true);
        formatSuccess(`Agent ${agentId} enabled`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  agentCmd
    .command('disable')
    .description('Disable an agent')
    .argument('[agent-id]', 'Agent ID')
    .option('--workspace <path>', 'Workspace path')
    .action(async (agentId: string | undefined, options: { workspace?: string }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        if (!agentId) {
          const agents = await agentService.getAgents(workspacePath, true);
          const selectedId = await selectAgent(workspacePath, agents);
          if (selectedId) agentId = selectedId;
        }

        if (!agentId) {
          formatError('No agent selected');
          process.exit(1);
        }

        await agentService.setAgentEnabled(workspacePath, agentId, false);
        formatSuccess(`Agent ${agentId} disabled`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
