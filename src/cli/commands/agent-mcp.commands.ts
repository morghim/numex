/**
 * Agent CLI: check-mcp
 */

import type { Command } from 'commander';
import { formatError, formatSuccess, formatInfo, formatSection, formatTable, formatWarning, formatJSON } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';

export function registerAgentMcpCommands(agentCmd: Command): void {
  agentCmd
    .command('check-mcp')
    .description('Check MCP tool availability for agents')
    .option('--workspace <path>', 'Workspace path')
    .option('--server <name>', 'MCP server name (e.g., github)', 'github')
    .option('--json', 'Output as JSON')
    .action(async (options: { workspace?: string; server?: string; json?: boolean }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const { verifyGitHubMCPTools } = await import('../../services/mcp-verification.service.js');

        formatSection('MCP Tool Availability Check');
        formatInfo(`Server: ${options.server}`);
        formatInfo(`Workspace: ${workspacePath}\n`);

        const result = await verifyGitHubMCPTools(workspacePath);

        if (options.json) {
          formatJSON(result);
          return;
        }

        if (result.available) {
          formatSuccess('All required MCP tools are available');
        } else {
          formatError('Some required MCP tools are missing');
        }

        console.log('');

        formatSection('Required Tools');
        const requiredTools = [
          'mcp_github_pull_request_read',
          'mcp_github_pull_request_review_write',
          'mcp_github_add_comment_to_pending_review',
        ];

        const toolStatus = requiredTools.map((tool) => {
          const isAvailable = result.availableTools.includes(tool) || !result.missingTools.includes(tool);
          return { Tool: tool, Status: isAvailable ? '✅ Available' : '❌ Missing' };
        });
        formatTable(toolStatus, ['Tool', 'Status']);

        if (result.availableTools.length > 0) {
          console.log('');
          formatSection('Available Tools');
          result.availableTools.forEach((tool: string) => formatInfo(`  ✅ ${tool}`));
        }

        if (result.missingTools.length > 0) {
          console.log('');
          formatSection('Missing Tools');
          result.missingTools.forEach((tool: string) => formatError(`  ❌ ${tool}`));
        }

        if (result.error) {
          console.log('');
          formatSection('Error');
          formatError(result.error);
        }

        if (result.details) {
          console.log('');
          formatSection('Details');
          console.log(`  Server: ${result.details.serverName}`);
          console.log(`  Available Tools: ${result.details.toolCount}/${result.details.requiredToolCount}`);
        }

        console.log('');
        formatSection('Recommendations');
        if (result.available) {
          formatSuccess('All required tools are available. Agents can submit PR reviews via MCP.');
        } else {
          formatWarning('Some required tools are missing. Agents will fall back to manual submission.');
          console.log('');
          console.log('To fix:');
          console.log('  1. Ensure GitHub CLI is installed: gh --version');
          console.log('  2. Authenticate GitHub CLI: gh auth login');
          console.log('  3. Verify Cursor has MCP servers configured');
          console.log('  4. Check that agent has access to MCP tools');
        }

        if (!result.available) {
          process.exit(1);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
