/**
 * Knowledge Base CLI Commands
 */

import { Command } from 'commander';
import { knowledgeBaseService } from '../../services/knowledge-base.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { logger } from '../../utils/logger.js';

export function registerKBCommands(program: Command) {
  const kbCmd = program
    .command('kb')
    .description('Knowledge Base operations')
    .alias('knowledge');

  // List entries
  kbCmd
    .command('list')
    .description('List knowledge base entries')
    .alias('ls')
    .option('--workspace <path>', 'Workspace path')
    .option('--type <type>', 'Filter by content type')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const entries = await knowledgeBaseService.getEntriesByProject(
          workspacePath,
          options.type
        );

        if (options.json) {
          logger.info(JSON.stringify(entries, null, 2));
          return;
        }

        formatSection('Knowledge Base Entries');
        if (entries.length === 0) {
          formatInfo('No entries found');
          return;
        }

        const tableData = entries.map((entry) => ({
          ID: entry.id.substring(0, 12) + '...',
          Type: entry.contentType,
          'Task ID': entry.taskId?.substring(0, 12) + '...' || '-',
          'Agent ID': entry.agentId.substring(0, 12) + '...',
          Created: entry.createdAt.toISOString().split('T')[0],
        }));

        formatTable(tableData, ['ID', 'Type', 'Task ID', 'Agent ID', 'Created']);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Show entry
  kbCmd
    .command('show')
    .description('Show knowledge base entry')
    .argument('<entry-id>', 'Entry ID')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (entryId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Search for entry across all projects (simplified - would need global search)
        formatInfo('Entry search');
        formatInfo('Use --json flag to see full entry details');
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // Search entries
  kbCmd
    .command('search')
    .description('Search knowledge base')
    .argument('<query>', 'Search query')
    .option('--workspace <path>', 'Workspace path')
    .option('--type <type>', 'Filter by content type')
    .option('--json', 'Output as JSON')
    .action(async (query, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const entries = await knowledgeBaseService.searchEntries(
          workspacePath,
          query,
          options.type
        );

        if (options.json) {
          logger.info(JSON.stringify(entries, null, 2));
          return;
        }

        formatSection(`Search Results: "${query}"`);
        if (entries.length === 0) {
          formatInfo('No results found');
          return;
        }

        logger.info(`Found ${entries.length} entries:`);
        entries.forEach((entry, index) => {
          logger.info(`\n${index + 1}. [${entry.contentType}] ${entry.id}`);
          logger.info(`   Task: ${entry.taskId || 'N/A'}`);
          logger.info(`   Created: ${entry.createdAt.toISOString()}`);
        });
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });
}
