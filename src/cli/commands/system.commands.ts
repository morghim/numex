/**
 * System CLI Commands
 */

import { Command } from 'commander';
import { formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { getTemporalConfig } from '../../config/temporal.config.js';
import { execSync } from 'child_process';
import { logger } from '../../utils/logger.js';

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
        logger.info(`Temporal Address: ${temporalConfig.address}`);
        logger.info(`Temporal Namespace: ${temporalConfig.namespace}`);
        logger.info(`Temporal Task Queue: ${temporalConfig.taskQueue}`);

        // Check Docker (Temporal)
        try {
          const dockerStatus = execSync('docker ps --filter name=temporal --format "{{.Names}}: {{.Status}}"', {
            encoding: 'utf-8',
          }).trim();
          logger.info(`\nDocker Containers:`);
          logger.info(dockerStatus || '  No Temporal containers running');
        } catch {
          logger.info(`\nDocker: Not available or Temporal not running`);
        }

        // Check GitHub CLI
        try {
          execSync('gh --version', { stdio: 'ignore' });
          logger.info(`\nGitHub CLI: ✅ Installed`);
        } catch {
          logger.info(`\nGitHub CLI: ❌ Not installed`);
        }

        // Check Cursor CLI
        try {
          execSync('which agent', { stdio: 'ignore' });
          logger.info(`Cursor CLI: ✅ Available`);
        } catch {
          logger.info(`Cursor CLI: ⚠️  Check AGENT_CMD environment variable`);
        }
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });

  // System logs
  systemCmd
    .command('logs')
    .description('View system logs')
    .option('--tail <n>', 'Number of lines to show', '50')
    .option('--follow', 'Follow log output')
    .action(async (options) => {
      try {
        formatInfo('System logs');
        formatInfo('Logs are output to console');
        formatInfo('For Temporal logs, check: docker-compose logs -f temporal');
      } catch (error: any) {
        formatError(error.message);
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
        logger.info('Temporal:');
        logger.info(`  Address: ${temporalConfig.address}`);
        logger.info(`  Namespace: ${temporalConfig.namespace}`);
        logger.info(`  Task Queue: ${temporalConfig.taskQueue}`);

        logger.info('\nEnvironment Variables:');
        logger.info(`  TEMPORAL_ADDRESS: ${process.env.TEMPORAL_ADDRESS || 'not set'}`);
        logger.info(`  TEMPORAL_NAMESPACE: ${process.env.TEMPORAL_NAMESPACE || 'not set'}`);
        logger.info(`  TEMPORAL_TASK_QUEUE: ${process.env.TEMPORAL_TASK_QUEUE || 'not set'}`);
        logger.info(`  AGENT_CMD: ${process.env.AGENT_CMD || 'not set'}`);
      } catch (error: any) {
        formatError(error.message);
        process.exit(1);
      }
    });
}
