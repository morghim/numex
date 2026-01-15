/**
 * Agent CLI Commands
 */

import { Command } from 'commander';
import { agentService } from '../../services/agent.service';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output';
import { selectProject, selectAgent } from '../utils/prompts';

export function registerAgentCommands(program: Command) {
  const agentCmd = program
    .command('agent')
    .description('Manage agents')
    .alias('a');

  // List agents
  agentCmd
    .command('list')
    .description('List agents')
    .alias('ls')
    .option('--workspace <path>', 'Workspace path')
    .option('--all', 'Show disabled agents')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const agents = await agentService.getAgents(workspacePath, !options.all);

        if (options.json) {
          console.log(JSON.stringify(agents, null, 2));
          return;
        }

        formatSection('Agents');
        if (agents.length === 0) {
          formatInfo('No agents found');
          return;
        }

        const tableData = agents.map((agent) => ({
          Type: agent.type,
          Name: agent.name,
          Status: agent.enabled ? 'Enabled' : 'Disabled',
          Specializations: agent.specializations.slice(0, 2).join(', '),
          'File Patterns': agent.filePatterns.length,
        }));

        formatTable(tableData, ['Type', 'Name', 'Status', 'Specializations', 'File Patterns']);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Show agent
  agentCmd
    .command('show')
    .description('Show agent details')
    .argument('[agent-id]', 'Agent ID or type')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (agentId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        let agent;
        if (agentId) {
          // Try as ID first, then as type
          agent = await agentService.getAgent(workspacePath, agentId);
          if (!agent) {
            agent = await agentService.getAgentByType(workspacePath, agentId);
          }
        } else {
          const agents = await agentService.getAgents(workspacePath);
          const selectedId = await selectAgent(workspacePath, agents);
          if (selectedId) {
            agent = await agentService.getAgent(workspacePath, selectedId);
          }
        }

        if (!agent) {
          formatError('Agent not found');
          process.exit(1);
        }

        if (options.json) {
          console.log(JSON.stringify(agent, null, 2));
          return;
        }

        formatSection('Agent Details');
        console.log(`ID: ${agent.id}`);
        console.log(`Type: ${agent.type}`);
        console.log(`Name: ${agent.name}`);
        console.log(`Description: ${agent.description || '-'}`);
        console.log(`Status: ${agent.enabled ? 'Enabled' : 'Disabled'}`);
        console.log(`Specializations: ${agent.specializations.join(', ')}`);
        console.log(`Labels: ${agent.labels.join(', ')}`);
        console.log(`File Patterns: ${agent.filePatterns.length}`);
        console.log(`File Mappings: ${agent.fileMappings.length}`);
        console.log(`Max Concurrent Tasks: ${agent.limitsConfig.maxConcurrentTasks}`);
        console.log(`Timeout: ${agent.limitsConfig.timeout / 1000}s`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Enable/disable agent
  agentCmd
    .command('enable')
    .description('Enable an agent')
    .argument('[agent-id]', 'Agent ID')
    .option('--workspace <path>', 'Workspace path')
    .action(async (agentId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        if (!agentId) {
          const agents = await agentService.getAgents(workspacePath, false);
          const selectedId = await selectAgent(workspacePath, agents);
          if (selectedId) {
            agentId = selectedId;
          }
        }

        if (!agentId) {
          formatError('No agent selected');
          process.exit(1);
        }

        await agentService.setAgentEnabled(workspacePath, agentId, true);
        formatSuccess(`Agent ${agentId} enabled`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  agentCmd
    .command('disable')
    .description('Disable an agent')
    .argument('[agent-id]', 'Agent ID')
    .option('--workspace <path>', 'Workspace path')
    .action(async (agentId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        if (!agentId) {
          const agents = await agentService.getAgents(workspacePath, true);
          const selectedId = await selectAgent(workspacePath, agents);
          if (selectedId) {
            agentId = selectedId;
          }
        }

        if (!agentId) {
          formatError('No agent selected');
          process.exit(1);
        }

        await agentService.setAgentEnabled(workspacePath, agentId, false);
        formatSuccess(`Agent ${agentId} disabled`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });
}
