/**
 * Metrics CLI Commands
 */

import { Command } from 'commander';
import { metricsService } from '../../services/metrics.service.js';
import { kpiDashboardService } from '../../services/kpi-dashboard.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';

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
          console.log(JSON.stringify(metrics, null, 2));
          return;
        }

        formatSection(`Agent Metrics: ${agentId}`);
        console.log(`\nSuccess Rate: ${metrics.successRate.toFixed(2)}%`);
        console.log(`Average Completion Time: ${(metrics.averageCompletionTime / 1000).toFixed(2)}s`);
        console.log(`Total Tasks: ${metrics.totalTasks}`);
        console.log(`Completed: ${metrics.completedTasks}`);
        console.log(`Failed: ${metrics.failedTasks}\n`);
      } catch (error: unknown) {
        formatError(`Failed to get agent metrics: ${error instanceof Error ? error.message : String(error)}`);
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
          console.log(JSON.stringify(metrics, null, 2));
          return;
        }

        formatSection(`Task Metrics: ${taskId}`);
        console.log(`\nDuration: ${(metrics.duration / 1000).toFixed(2)}s`);
        console.log(`Success: ${metrics.success ? 'Yes' : 'No'}`);
        console.log(`Agent: ${metrics.agentId}`);
        if (metrics.resourceUsage) {
          console.log(`\nResource Usage:`);
          if (metrics.resourceUsage.tokens) {
            console.log(`  Tokens: ${metrics.resourceUsage.tokens}`);
          }
          if (metrics.resourceUsage.apiCalls) {
            console.log(`  API Calls: ${metrics.resourceUsage.apiCalls}`);
          }
        }
        console.log('');
      } catch (error: unknown) {
        formatError(`Failed to get task metrics: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

  // Dashboard
  metricsCmd
    .command('kpi')
    .description('Show KPI dashboard metrics (learning decision loop)')
    .option('--workspace <path>', 'Workspace path')
    .option('--days <number>', 'Time window in days', '30')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || process.cwd();
        const days = Number(options.days || 30);
        const dashboard = await kpiDashboardService.getDashboard(
          workspacePath,
          Number.isFinite(days) ? days : 30
        );

        if (options.json) {
          console.log(JSON.stringify(dashboard, null, 2));
          return;
        }

        const totals = (dashboard.totals || {}) as Record<string, number>;
        formatSection('KPI Dashboard');
        console.log(`\nWindow: ${(dashboard.timeWindowDays as number) || days} day(s)`);
        console.log(`First-pass success rate: ${(totals.firstPassSuccessRate || 0).toFixed(2)}%`);
        console.log(`Reopen rate: ${(totals.reopenRate || 0).toFixed(2)}%`);
        console.log(`Suggestion acceptance: ${(totals.suggestionAcceptanceRate || 0).toFixed(2)}%`);
        console.log(`Rule effectiveness: ${(totals.ruleEffectivenessRate || 0).toFixed(2)}%`);
        console.log(`Skill avg time saved: ${(totals.skillAvgTimeSavedPct || 0).toFixed(2)}%`);
        console.log(`Cost per successful task: $${(totals.costPerSuccessfulTask || 0).toFixed(4)}\n`);

        const byTaskType = Array.isArray(dashboard.byTaskType)
          ? dashboard.byTaskType.map((row: Record<string, unknown>) => ({
              Type: row.taskType,
              Total: row.total,
              'First-pass %': Number(row.firstPassSuccessRate || 0).toFixed(2),
              'Reopen %': Number(row.reopenRate || 0).toFixed(2),
            }))
          : [];
        if (byTaskType.length > 0) {
          formatInfo('By task type');
          formatTable(byTaskType, ['Type', 'Total', 'First-pass %', 'Reopen %']);
        }
      } catch (error: unknown) {
        formatError(`Failed to get KPI dashboard: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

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
          console.log(JSON.stringify(dashboard, null, 2));
          return;
        }

        formatSection('Metrics Dashboard');
        console.log(`\nTotal Tasks: ${dashboard.totalTasks}`);
        console.log(`Completed: ${dashboard.completedTasks}`);
        console.log(`Failed: ${dashboard.failedTasks}`);
        console.log(`Average Completion Time: ${(dashboard.averageCompletionTime / 1000).toFixed(2)}s`);
        console.log(`Total Cost: $${dashboard.totalCost.toFixed(2)}`);
        console.log(`\nTop Agents:`);
        const agentTable = dashboard.topAgents.map((a) => ({
          Agent: a.agentId,
          'Success Rate': `${a.successRate.toFixed(2)}%`,
        }));
        formatTable(agentTable, ['Agent', 'Success Rate']);
      } catch (error: unknown) {
        formatError(`Failed to get dashboard: ${error instanceof Error ? error.message : String(error)}`);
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
      } catch (error: unknown) {
        formatError(`Failed to export metrics: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });
}
