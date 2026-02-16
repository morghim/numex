/**
 * Agent CLI: add-default
 */

import type { Command } from 'commander';
import { agentService } from '../../services/agent.service.js';
import { formatError, formatSuccess, formatInfo, formatSection, formatWarning } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { defaultAgentConfigs } from '../../config/agent-defaults.config.js';
import type { CreateAgentInput } from '../../database/repositories/agent.repository.js';

export function registerAgentDefaultsCommands(agentCmd: Command): void {
  agentCmd
    .command('add-default')
    .description('Add default agent configurations (planner, implementer, verifier, QA, security)')
    .alias('add-defaults')
    .option('--workspace <path>', 'Workspace path')
    .option('--types <types>', 'Comma-separated list of agent types to add (default: all)', 'planner,implementer,verifier,qa,security')
    .option('--json', 'Output as JSON')
    .action(async (options: { workspace?: string; types?: string; json?: boolean }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        formatSection('Adding Default Agents');
        formatInfo(`Workspace: ${workspacePath}\n`);

        const typesToAdd = (options.types || '').split(',').map((t: string) => t.trim());
        const availableTypes = ['planner', 'implementer', 'verifier', 'qa', 'security'];
        const validTypes = typesToAdd.filter((t: string) => availableTypes.includes(t));

        if (validTypes.length === 0) {
          formatError('No valid agent types specified');
          process.exit(1);
        }

        formatInfo(`Adding agents: ${validTypes.join(', ')}\n`);

        const results: { type: string; status: string; agentId?: string; error?: string; reason?: string }[] = [];

        for (const agentType of validTypes) {
          try {
            const existingAgent = await agentService.getAgentByType(workspacePath, agentType);
            if (existingAgent) {
              formatWarning(`⚠️  Agent type '${agentType}' already exists, skipping...`);
              results.push({ type: agentType, status: 'skipped', reason: 'already exists' });
              continue;
            }

            const defaultConfig = defaultAgentConfigs[agentType];
            if (!defaultConfig) {
              formatWarning(`⚠️  No default config for '${agentType}', skipping...`);
              results.push({ type: agentType, status: 'skipped', reason: 'no default config' });
              continue;
            }

            const agentInput: CreateAgentInput = {
              type: defaultConfig.type,
              name: defaultConfig.name,
              description: defaultConfig.description,
              enabled: true,
              capabilities: defaultConfig.capabilities,
              specializations: defaultConfig.specializations,
              filePatterns: defaultConfig.filePatterns,
              fileMappings: [],
              labels: defaultConfig.labels,
              promptConfig: defaultConfig.prompt,
              validationConfig: defaultConfig.validation,
              limitsConfig: defaultConfig.limits,
              projectId: '',
            };

            const agent = await agentService.createAgent(workspacePath, agentInput);
            formatSuccess(`✅ Created ${agent.name} (${agent.type})`);
            results.push({ type: agentType, status: 'created', agentId: agent.id });
          } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            formatError(`❌ Failed to create ${agentType}: ${msg}`);
            results.push({ type: agentType, status: 'failed', error: msg });
          }
        }

        if (options.json) {
          console.log(JSON.stringify(results, null, 2));
          return;
        }

        formatSection('Summary');
        const created = results.filter((r) => r.status === 'created').length;
        const skipped = results.filter((r) => r.status === 'skipped').length;
        const failed = results.filter((r) => r.status === 'failed').length;

        formatInfo(`Created: ${created}`);
        formatInfo(`Skipped: ${skipped}`);
        if (failed > 0) formatError(`Failed: ${failed}`);

        if (created > 0) {
          formatSuccess(`\n✅ Successfully added ${created} default agent(s)!`);
          formatInfo(`\nYou can now use: npm run cli agent complex-workflow <task-id>`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
