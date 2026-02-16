/**
 * System CLI Commands
 */

import { Command } from 'commander';
import { formatError, formatInfo, formatSection } from '../utils/output.js';
import { getTemporalConfig } from '../../config/temporal.config.js';
import { execSync } from 'child_process';

export function registerSystemCommands(program: Command) {
  const systemCmd = program
    .command('system')
    .description('System management')
    .alias('sys');

  // System status
  systemCmd
    .command('status')
    .description('Show system status')
    .action(async () => {
      try {
        formatSection('System Status');

        // Check Temporal
        const temporalConfig = getTemporalConfig();
        console.log(`Temporal Address: ${temporalConfig.address}`);
        console.log(`Temporal Namespace: ${temporalConfig.namespace}`);
        console.log(`Temporal Task Queue: ${temporalConfig.taskQueue}`);

        // Check Docker (Temporal)
        try {
          const dockerStatus = execSync('docker ps --filter name=temporal --format "{{.Names}}: {{.Status}}"', {
            encoding: 'utf-8',
          }).trim();
          console.log(`\nDocker Containers:`);
          console.log(dockerStatus || '  No Temporal containers running');
        } catch {
          console.log(`\nDocker: Not available or Temporal not running`);
        }

        // Check GitHub CLI
        try {
          execSync('gh --version', { stdio: 'ignore' });
          console.log(`\nGitHub CLI: ✅ Installed`);
        } catch {
          console.log(`\nGitHub CLI: ❌ Not installed`);
        }

        // Check Cursor CLI
        try {
          execSync('which agent', { stdio: 'ignore' });
          console.log(`Cursor CLI: ✅ Available`);
        } catch {
          console.log(`Cursor CLI: ⚠️  Check AGENT_CMD environment variable`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // System logs
  systemCmd
    .command('logs')
    .description('View system logs')
    .option('--tail <n>', 'Number of lines to show', '50')
    .option('--follow', 'Follow log output')
    .action(async (_options) => {
      try {
        formatInfo('System logs');
        formatInfo('Logs are output to console');
        formatInfo('For Temporal logs, check: docker-compose logs -f temporal');
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // System config
  systemCmd
    .command('config')
    .description('Show system configuration')
    .action(async () => {
      try {
        formatSection('System Configuration');

        const temporalConfig = getTemporalConfig();
        console.log('Temporal:');
        console.log(`  Address: ${temporalConfig.address}`);
        console.log(`  Namespace: ${temporalConfig.namespace}`);
        console.log(`  Task Queue: ${temporalConfig.taskQueue}`);

        console.log('\nEnvironment Variables:');
        console.log(`  TEMPORAL_ADDRESS: ${process.env.TEMPORAL_ADDRESS || 'not set'}`);
        console.log(`  TEMPORAL_NAMESPACE: ${process.env.TEMPORAL_NAMESPACE || 'not set'}`);
        console.log(`  TEMPORAL_TASK_QUEUE: ${process.env.TEMPORAL_TASK_QUEUE || 'not set'}`);
        console.log(`  AGENT_CMD: ${process.env.AGENT_CMD || 'not set'}`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
