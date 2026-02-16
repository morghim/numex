/**
 * Agent CLI: complex-workflow
 */

import type { Command } from 'commander';
import * as path from 'path';
import { formatError, formatSuccess, formatInfo, formatSection, formatWarning } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';

export function registerAgentWorkflowCommands(agentCmd: Command): void {
  agentCmd
    .command('complex-workflow')
    .description('Run complex multi-agent workflow (planner → implementer → verifier → QA → security)')
    .alias('cw')
    .argument('<task-id>', 'Task ID to process')
    .option('--workspace <path>', 'Workspace path')
    .option('--skip-planner', 'Skip planning stage')
    .option('--skip-verifier', 'Skip verification stage')
    .option('--skip-qa', 'Skip QA stage')
    .option('--skip-security', 'Skip security review (not recommended)')
    .option('--json', 'Output as JSON')
    .action(async (taskId: string, options: { workspace?: string; skipPlanner?: boolean; skipVerifier?: boolean; skipQa?: boolean; skipSecurity?: boolean; json?: boolean }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        formatSection('Complex Multi-Agent Workflow');
        formatInfo(`Task ID: ${taskId}`);
        formatInfo(`Workspace: ${workspacePath}\n`);

        const scriptPath = path.resolve(process.cwd(), 'scripts', 'complex-workflow.ts');
        const scriptUrl = `file://${scriptPath}`;
        const { runComplexWorkflow } = await import(scriptUrl);

        const workflowOptions = {
          skipPlanner: options.skipPlanner || false,
          skipVerifier: options.skipVerifier || false,
          skipQA: options.skipQa || false,
          skipSecurity: options.skipSecurity || false,
        };

        if (workflowOptions.skipSecurity) {
          formatWarning('⚠️  Security review is being skipped. This is not recommended for production code.\n');
        }

        const result = await runComplexWorkflow(workspacePath, taskId, workflowOptions);

        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
          return;
        }

        if (result.success) {
          formatSuccess('\n✅ Complex workflow completed successfully!');

          if (result.results.planner) {
            console.log('\n📋 Planning:');
            console.log(`   Status: ${result.results.planner.success ? '✅ Success' : '❌ Failed'}`);
            if (result.results.planner.plan) console.log(`   Plan: ${result.results.planner.plan.substring(0, 100)}...`);
          }
          if (result.results.implementer) {
            console.log('\n💻 Implementation:');
            console.log(`   Status: ${result.results.implementer.success ? '✅ Success' : '❌ Failed'}`);
            console.log(`   Changes: ${result.results.implementer.changes.length}`);
          }
          if (result.results.verifier) {
            console.log('\n✅ Verification:');
            console.log(`   Status: ${result.results.verifier.success ? '✅ Passed' : '⚠️  Issues found'}`);
            if (result.results.verifier.issues.length > 0) console.log(`   Issues: ${result.results.verifier.issues.join(', ')}`);
          }
          if (result.results.qa) {
            console.log('\n🧪 QA:');
            console.log(`   Status: ${result.results.qa.success ? '✅ Success' : '❌ Failed'}`);
            if (result.results.qa.testResults) console.log(`   Results: ${result.results.qa.testResults.substring(0, 100)}...`);
          }
          if (result.results.security) {
            console.log('\n🔒 Security:');
            console.log(`   Status: ${result.results.security.success ? '✅ Passed' : '⚠️  Vulnerabilities found'}`);
            if (result.results.security.vulnerabilities.length > 0) {
              console.log(`   Vulnerabilities: ${result.results.security.vulnerabilities.length}`);
              result.results.security.vulnerabilities.forEach((v: string) => console.log(`     - ${v}`));
            }
            if (result.results.security.recommendations.length > 0) {
              console.log(`   Recommendations: ${result.results.security.recommendations.length}`);
              result.results.security.recommendations.forEach((r: string) => console.log(`     - ${r}`));
            }
          }
        } else {
          formatError(`\n❌ Workflow failed at stage: ${result.stage}`);
          if (result.error) formatError(`Error: ${result.error}`);
          process.exit(1);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
