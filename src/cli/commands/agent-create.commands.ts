/**
 * Agent CLI: create (interactive)
 */

import type { Command } from 'commander';
import inquirer from 'inquirer';
import { agentService } from '../../services/agent.service.js';
import { formatError, formatSuccess, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { defaultAgentConfigs, type AgentConfig } from '../../config/agent-defaults.config.js';
import type { CreateAgentInput } from '../../database/repositories/agent.repository.js';

export function registerAgentCreateCommands(agentCmd: Command): void {
  agentCmd
    .command('create')
    .description('Create a new agent (interactive)')
    .alias('add')
    .option('--workspace <path>', 'Workspace path')
    .action(async (options: { workspace?: string }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        formatSection('Create New Agent');
        formatInfo('This will guide you through creating a new agent.\n');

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
        let defaultConfig: AgentConfig | null = null;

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
                if (!input.trim()) return 'Agent type is required';
                if (!/^[a-z0-9-]+$/.test(input.trim())) return 'Agent type must contain only lowercase letters, numbers, and hyphens';
                return true;
              },
            },
          ]);
          agentType = customType.trim();
        }

        const { agentName } = await inquirer.prompt([
          {
            type: 'input',
            name: 'agentName',
            message: 'Agent name:',
            default: defaultConfig?.name || `${agentType.charAt(0).toUpperCase() + agentType.slice(1)} Agent`,
            validate: (input: string) => (input.trim() ? true : 'Agent name is required'),
          },
        ]);

        const { description } = await inquirer.prompt([
          {
            type: 'input',
            name: 'description',
            message: 'Agent description:',
            default: defaultConfig?.description || `Agent for ${agentType} tasks`,
          },
        ]);

        const { specializationsInput } = await inquirer.prompt([
          {
            type: 'input',
            name: 'specializationsInput',
            message: 'Specializations (comma-separated):',
            default: defaultConfig?.specializations?.join(', ') || agentType,
            validate: (input: string) => (input.trim() ? true : 'At least one specialization is required'),
          },
        ]);
        const specializations = specializationsInput.split(',').map((s: string) => s.trim()).filter(Boolean);

        const { filePatternsInput } = await inquirer.prompt([
          {
            type: 'input',
            name: 'filePatternsInput',
            message: 'File patterns (comma-separated, e.g., "**/*.ts", "**/api/**"):',
            default: defaultConfig?.filePatterns?.join(', ') || '**/*',
          },
        ]);
        const filePatterns = filePatternsInput.split(',').map((p: string) => p.trim()).filter(Boolean);

        const { labelsInput } = await inquirer.prompt([
          {
            type: 'input',
            name: 'labelsInput',
            message: 'Labels (comma-separated):',
            default: defaultConfig?.labels?.join(', ') || agentType,
          },
        ]);
        const labels = labelsInput.split(',').map((l: string) => l.trim()).filter(Boolean);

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

        const { maxConcurrentTasks } = await inquirer.prompt([
          {
            type: 'number',
            name: 'maxConcurrentTasks',
            message: 'Max concurrent tasks:',
            default: defaultConfig?.limits?.maxConcurrentTasks || 5,
            validate: (input: number) => (input >= 1 && input <= 20 ? true : 'Max concurrent tasks must be between 1 and 20'),
          },
        ]);

        const { timeoutMinutes } = await inquirer.prompt([
          {
            type: 'number',
            name: 'timeoutMinutes',
            message: 'Timeout (minutes):',
            default: defaultConfig?.limits?.timeout ? Math.round(defaultConfig.limits.timeout / 60000) : 60,
            validate: (input: number) => (input >= 1 && input <= 120 ? true : 'Timeout must be between 1 and 120 minutes'),
          },
        ]);

        const { enabled } = await inquirer.prompt([
          { type: 'confirm', name: 'enabled', message: 'Enable agent immediately?', default: true },
        ]);

        const promptConfig = defaultConfig?.prompt || {
          systemPrompt: `You are a ${agentName}. ${description}`,
          focusInstructions: [`Focus on ${agentType} tasks`, 'Follow best practices'],
          contextInstructions: ['Review related code', 'Check project structure'],
        };

        const validationConfig = defaultConfig?.validation || { mustCompile: true, linting: true };

        const limitsConfig = {
          maxConcurrentTasks,
          timeout: timeoutMinutes * 60 * 1000,
        };

        const agentInput: CreateAgentInput = {
          type: agentType,
          name: agentName.trim(),
          description: description.trim() || null,
          enabled,
          capabilities: capabilitiesObj,
          specializations,
          filePatterns,
          fileMappings: [],
          labels,
          promptConfig,
          validationConfig,
          limitsConfig,
          projectId: '',
        };

        formatInfo('\nCreating agent...');
        const agent = await agentService.createAgent(workspacePath, agentInput);

        formatSuccess(`\n✅ Agent created successfully!`);
        formatInfo(`   ID: ${agent.id}`);
        formatInfo(`   Type: ${agent.type}`);
        formatInfo(`   Name: ${agent.name}`);
        formatInfo(`   Status: ${agent.enabled ? 'Enabled' : 'Disabled'}`);
        formatInfo(`\nYou can now use this agent for task assignment.`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
