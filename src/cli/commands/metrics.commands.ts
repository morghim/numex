/**
 * Metrics CLI Commands
 */

import { Command } from 'commander';
import { metricsService } from '../../services/metrics.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { logger } from '../../utils/logger.js';

export function registerMetricsCommands(program: Command) {
  const metricsCmd = program
    .command('metrics')
    .description('View metrics and analytics')
    .alias('m');

  // Agent metrics
  metricsCmd
    .command('agent <agent-id>')
    .description('Show agent performance metrics')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (agentId, options) => {
      try {
        const workspacePath = options.workspace || process.cwd();
        const metrics = await metricsService.getAgentMetrics(workspacePath, agentId);

        if (!metrics) {
          formatError(`No metrics found for agent ${agentId}`);
          process.exit(1);
        }

        if (options.json) {
          logger.info(JSON.stringify(metrics, null, 2));
          return;
        }

        formatSection(`Agent Metrics: ${agentId}`);
        logger.info(`\nSuccess Rate: ${metrics.successRate.toFixed(2)}%`);
        logger.info(`Average Completion Time: ${(metrics.averageCompletionTime / 1000).toFixed(2)}s`);
        logger.info(`Total Tasks: ${metrics.totalTasks}`);
        logger.info(`Completed: ${metrics.completedTasks}`);
        logger.info(`Failed: ${metrics.failedTasks}\n`);
      } catch (error: any) {
        formatError(`Failed to get agent metrics: ${error.message}`);
        process.exit(1);
      }
    });

  // Task metrics
  metricsCmd
    .command('task <task-id>')
    .description('Show task metrics')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (taskId, options) => {
      try {
        const workspacePath = options.workspace || process.cwd();
        const metrics = await metricsService.getTaskMetrics(workspacePath, taskId);

        if (!metrics) {
          formatError(`No metrics found for task ${taskId}`);
          process.exit(1);
        }

        if (options.json) {
          logger.info(JSON.stringify(metrics, null, 2));
          return;
        }

        formatSection(`Task Metrics: ${taskId}`);
        logger.info(`\nDuration: ${(metrics.duration / 1000).toFixed(2)}s`);
        logger.info(`Success: ${metrics.success ? 'Yes' : 'No'}`);
        logger.info(`Agent: ${metrics.agentId}`);
        if (metrics.resourceUsage) {
          logger.info(`\nResource Usage:`);
          if (metrics.resourceUsage.tokens) {
            logger.info(`  Tokens: ${metrics.resourceUsage.tokens}`);
          }
          if (metrics.resourceUsage.apiCalls) {
            logger.info(`  API Calls: ${metrics.resourceUsage.apiCalls}`);
          }
        }
        logger.info('');
      } catch (error: any) {
        formatError(`Failed to get task metrics: ${error.message}`);
        process.exit(1);
      }
    });

  // Dashboard
  metricsCmd
    .command('dashboard')
    .description('Show overall metrics dashboard')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || process.cwd();
        const dashboard = await metricsService.getDashboardMetrics(workspacePath);

        if (options.json) {
          logger.info(JSON.stringify(dashboard, null, 2));
          return;
        }

        formatSection('Metrics Dashboard');
        logger.info(`\nTotal Tasks: ${dashboard.totalTasks}`);
        logger.info(`Completed: ${dashboard.completedTasks}`);
        logger.info(`Failed: ${dashboard.failedTasks}`);
        logger.info(`Average Completion Time: ${(dashboard.averageCompletionTime / 1000).toFixed(2)}s`);
        logger.info(`Total Cost: $${dashboard.totalCost.toFixed(2)}`);
        logger.info(`\nTop Agents:`);
        const agentTable = dashboard.topAgents.map((a) => ({
          Agent: a.agentId,
          'Success Rate': `${a.successRate.toFixed(2)}%`,
        }));
        formatTable(agentTable, ['Agent', 'Success Rate']);
      } catch (error: any) {
        formatError(`Failed to get dashboard: ${error.message}`);
        process.exit(1);
      }
    });

  // Export metrics
  metricsCmd
    .command('export')
    .description('Export metrics to CSV/JSON')
    .option('--workspace <path>', 'Workspace path')
    .option('--format <format>', 'Export format (csv|json)', 'json')
    .option('--output <file>', 'Output file path')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || process.cwd();
        const dashboard = await metricsService.getDashboardMetrics(workspacePath);

        const output = options.output || `metrics_${Date.now()}.${options.format}`;

        if (options.format === 'json') {
          const { promises: fs } = await import('fs');
          await fs.writeFile(output, JSON.stringify(dashboard, null, 2));
        } else if (options.format === 'csv') {
          // Simple CSV export
          const csv = [
            'Metric,Value',
            `Total Tasks,${dashboard.totalTasks}`,
            `Completed Tasks,${dashboard.completedTasks}`,
            `Failed Tasks,${dashboard.failedTasks}`,
            `Average Completion Time,${dashboard.averageCompletionTime}`,
            `Total Cost,${dashboard.totalCost}`,
          ].join('\n');
          const { promises: fs } = await import('fs');
          await fs.writeFile(output, csv);
        }

        formatSuccess(`Exported metrics to ${output}`);
      } catch (error: any) {
        formatError(`Failed to export metrics: ${error.message}`);
        process.exit(1);
      }
    });
}
