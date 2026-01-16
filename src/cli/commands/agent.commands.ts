/**
 * Agent CLI Commands
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import { agentService } from '../../services/agent.service';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output';
import { selectProject, selectAgent } from '../utils/prompts';
import { defaultAgentConfigs } from '../../config/agent-defaults.config';
import type { CreateAgentInput } from '../../database/repositories/agent.repository';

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

  // Create agent
  agentCmd
    .command('create')
    .description('Create a new agent (interactive)')
    .alias('add')
    .option('--workspace <path>', 'Workspace path')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        formatSection('Create New Agent');
        formatInfo('This will guide you through creating a new agent.\n');

        // Step 1: Select agent type or create custom
        const { agentTypeChoice } = await inquirer.prompt([
          {
            type: 'list',
            name: 'agentTypeChoice',
            message: 'Select agent type or create custom:',
            choices: [
              { name: 'Use predefined type (backend, frontend, qa, etc.)', value: 'predefined' },
              { name: 'Create custom agent type', value: 'custom' },
            ],
          },
        ]);

        let agentType: string;
        let defaultConfig: any = null;

        if (agentTypeChoice === 'predefined') {
          const { selectedType } = await inquirer.prompt([
            {
              type: 'list',
              name: 'selectedType',
              message: 'Select predefined agent type:',
              choices: Object.keys(defaultAgentConfigs).map((type) => ({
                name: `${type} - ${defaultAgentConfigs[type].name}`,
                value: type,
              })),
            },
          ]);
          agentType = selectedType;
          defaultConfig = defaultAgentConfigs[selectedType];
        } else {
          const { customType } = await inquirer.prompt([
            {
              type: 'input',
              name: 'customType',
              message: 'Enter agent type (e.g., "mobile", "ai", "security"):',
              validate: (input: string) => {
                if (!input.trim()) {
                  return 'Agent type is required';
                }
                if (!/^[a-z0-9-]+$/.test(input.trim())) {
                  return 'Agent type must contain only lowercase letters, numbers, and hyphens';
                }
                return true;
              },
            },
          ]);
          agentType = customType.trim();
        }

        // Step 2: Agent name
        const { agentName } = await inquirer.prompt([
          {
            type: 'input',
            name: 'agentName',
            message: 'Agent name:',
            default: defaultConfig?.name || `${agentType.charAt(0).toUpperCase() + agentType.slice(1)} Agent`,
            validate: (input: string) => {
              if (!input.trim()) {
                return 'Agent name is required';
              }
              return true;
            },
          },
        ]);

        // Step 3: Description
        const { description } = await inquirer.prompt([
          {
            type: 'input',
            name: 'description',
            message: 'Agent description:',
            default: defaultConfig?.description || `Agent for ${agentType} tasks`,
          },
        ]);

        // Step 4: Specializations
        const { specializationsInput } = await inquirer.prompt([
          {
            type: 'input',
            name: 'specializationsInput',
            message: 'Specializations (comma-separated):',
            default: defaultConfig?.specializations?.join(', ') || agentType,
            validate: (input: string) => {
              if (!input.trim()) {
                return 'At least one specialization is required';
              }
              return true;
            },
          },
        ]);
        const specializations = specializationsInput
          .split(',')
          .map((s: string) => s.trim())
          .filter((s: string) => s.length > 0);

        // Step 5: File patterns
        const { filePatternsInput } = await inquirer.prompt([
          {
            type: 'input',
            name: 'filePatternsInput',
            message: 'File patterns (comma-separated, e.g., "**/*.ts", "**/api/**"):',
            default: defaultConfig?.filePatterns?.join(', ') || '**/*',
          },
        ]);
        const filePatterns = filePatternsInput
          .split(',')
          .map((p: string) => p.trim())
          .filter((p: string) => p.length > 0);

        // Step 6: Labels
        const { labelsInput } = await inquirer.prompt([
          {
            type: 'input',
            name: 'labelsInput',
            message: 'Labels (comma-separated):',
            default: defaultConfig?.labels?.join(', ') || agentType,
          },
        ]);
        const labels = labelsInput
          .split(',')
          .map((l: string) => l.trim())
          .filter((l: string) => l.length > 0);

        // Step 7: Capabilities
        const { capabilities } = await inquirer.prompt([
          {
            type: 'checkbox',
            name: 'capabilities',
            message: 'Select capabilities:',
            choices: [
              { name: 'Can Read Files', value: 'canRead', checked: defaultConfig?.capabilities?.canRead ?? true },
              { name: 'Can Write Files', value: 'canWrite', checked: defaultConfig?.capabilities?.canWrite ?? true },
              { name: 'Can Test', value: 'canTest', checked: defaultConfig?.capabilities?.canTest ?? false },
              { name: 'Can Review', value: 'canReview', checked: defaultConfig?.capabilities?.canReview ?? false },
              { name: 'Can Deploy', value: 'canDeploy', checked: defaultConfig?.capabilities?.canDeploy ?? false },
            ],
          },
        ]);

        const capabilitiesObj = {
          canRead: capabilities.includes('canRead'),
          canWrite: capabilities.includes('canWrite'),
          canTest: capabilities.includes('canTest'),
          canReview: capabilities.includes('canReview'),
          canDeploy: capabilities.includes('canDeploy'),
        };

        // Step 8: Limits
        const { maxConcurrentTasks } = await inquirer.prompt([
          {
            type: 'number',
            name: 'maxConcurrentTasks',
            message: 'Max concurrent tasks:',
            default: defaultConfig?.limits?.maxConcurrentTasks || 5,
            validate: (input: number) => {
              if (input < 1 || input > 20) {
                return 'Max concurrent tasks must be between 1 and 20';
              }
              return true;
            },
          },
        ]);

        const { timeoutMinutes } = await inquirer.prompt([
          {
            type: 'number',
            name: 'timeoutMinutes',
            message: 'Timeout (minutes):',
            default: defaultConfig?.limits?.timeout ? Math.round(defaultConfig.limits.timeout / 60000) : 60,
            validate: (input: number) => {
              if (input < 1 || input > 120) {
                return 'Timeout must be between 1 and 120 minutes';
              }
              return true;
            },
          },
        ]);

        // Step 9: Enabled status
        const { enabled } = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'enabled',
            message: 'Enable agent immediately?',
            default: true,
          },
        ]);

        // Build prompt config from default or create basic one
        const promptConfig = defaultConfig?.prompt || {
          systemPrompt: `You are a ${agentName}. ${description}`,
          focusInstructions: [`Focus on ${agentType} tasks`, 'Follow best practices'],
          contextInstructions: ['Review related code', 'Check project structure'],
        };

        // Build validation config
        const validationConfig = defaultConfig?.validation || {
          mustCompile: true,
          linting: true,
        };

        // Build limits config
        const limitsConfig = {
          maxConcurrentTasks,
          timeout: timeoutMinutes * 60 * 1000, // Convert to milliseconds
        };

        // Create agent input
        const agentInput: CreateAgentInput = {
          type: agentType,
          name: agentName.trim(),
          description: description.trim() || null,
          enabled,
          capabilities: capabilitiesObj,
          specializations,
          filePatterns,
          fileMappings: [], // Empty by default, can be added later
          labels,
          promptConfig,
          validationConfig,
          limitsConfig,
          projectId: '', // Will be set by service
        };

        // Create agent
        formatInfo('\nCreating agent...');
        const agent = await agentService.createAgent(workspacePath, agentInput);

        formatSuccess(`\n✅ Agent created successfully!`);
        formatInfo(`   ID: ${agent.id}`);
        formatInfo(`   Type: ${agent.type}`);
        formatInfo(`   Name: ${agent.name}`);
        formatInfo(`   Status: ${agent.enabled ? 'Enabled' : 'Disabled'}`);
        formatInfo(`\nYou can now use this agent for task assignment.`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });
}
