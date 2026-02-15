/**
 * Knowledge Base CLI Commands
 */

import { Command } from 'commander';
import { knowledgeBaseService } from '../../services/knowledge-base.service.js';
import { formatTable, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';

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
          console.log(JSON.stringify(entries, null, 2));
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
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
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
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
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
          console.log(JSON.stringify(entries, null, 2));
          return;
        }

        formatSection(`Search Results: "${query}"`);
        if (entries.length === 0) {
          formatInfo('No results found');
          return;
        }

        console.log(`Found ${entries.length} entries:`);
        entries.forEach((entry, index) => {
          console.log(`\n${index + 1}. [${entry.contentType}] ${entry.id}`);
          console.log(`   Task: ${entry.taskId || 'N/A'}`);
          console.log(`   Created: ${entry.createdAt.toISOString()}`);
        });
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Semantic search entries
  kbCmd
    .command('semantic-search')
    .description('Semantic search knowledge base (vector similarity)')
    .argument('<query>', 'Search query (natural language)')
    .option('--workspace <path>', 'Workspace path')
    .option('--type <type>', 'Filter by content type')
    .option('--limit <n>', 'Max results', '10')
    .option('--json', 'Output as JSON')
    .action(async (query, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        formatInfo('🧠 Running semantic search (first run may download embedding model)...');

        const entries = await knowledgeBaseService.semanticSearch(
          workspacePath,
          query,
          options.type,
          parseInt(options.limit, 10)
        );

        if (options.json) {
          console.log(JSON.stringify(entries, null, 2));
          return;
        }

        formatSection(`Semantic Search Results: "${query}"`);
        if (entries.length === 0) {
          formatInfo('No results found (embedding service may be unavailable)');
          return;
        }

        console.log(`Found ${entries.length} semantically similar entries:`);
        entries.forEach((entry: unknown, index: number) => {
          const e = entry as { distance?: number; contentType?: string; id?: string; taskId?: string; createdAt?: { toISOString(): string } };
          const distance = e.distance !== undefined ? ` (distance: ${e.distance.toFixed(4)})` : '';
          console.log(`\n${index + 1}. [${e.contentType}] ${e.id}${distance}`);
          console.log(`   Task: ${e.taskId || 'N/A'}`);
          console.log(`   Created: ${e.createdAt?.toISOString?.() ?? 'N/A'}`);
        });
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
