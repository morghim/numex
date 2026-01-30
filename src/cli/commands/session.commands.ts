/**
 * Session CLI Commands
 * Create new session and connect to issue for Cursor chat
 */

import { Command } from 'commander';
import { randomUUID } from 'crypto';
import { sessionManager } from '../../services/session-manager.js';
import { formatSuccess, formatError, formatInfo } from '../utils/output.js';

export function registerSessionCommands(program: Command): void {
  const sessionCmd = program
    .command('session')
    .description('Manage chat sessions and connect to issues')
    .alias('s');

  sessionCmd
    .command('new')
    .description('Create a new session and connect it to an issue (for Cursor chat)')
    .requiredOption('--repo <repo>', 'GitHub repo (owner/repo)')
    .requiredOption('--issue <number>', 'Issue number', (v: string) => parseInt(v, 10))
    .option('--workspace <path>', 'Snapshot workspace path to associate with this session')
    .option('--json', 'Output session id as JSON only')
    .action(async (options: { repo: string; issue: number; workspace?: string; json?: boolean }) => {
      try {
        const repo = options.repo.trim();
        const issueNum = options.issue;
        if (isNaN(issueNum) || issueNum < 1) {
          formatError('--issue must be a positive number');
          process.exit(1);
        }

        const existing = await sessionManager.getSessionInfo(repo, issueNum);
        let sessionId: string;
        let isNew: boolean;

        if (existing) {
          sessionId = existing.sessionId;
          isNew = false;
          if (!options.json) {
            formatInfo(`Using existing session for ${repo}#${issueNum}`);
          }
        } else {
          sessionId = randomUUID();
          isNew = true;
          if (!options.json) {
            formatInfo(`Created new session for ${repo}#${issueNum}`);
          }
        }

        await sessionManager.saveSession(repo, issueNum, sessionId, options.workspace);

        if (options.json) {
          console.log(JSON.stringify({ sessionId, isNew, repo, issueNum }));
          return;
        }

        formatSuccess(`Session ID: ${sessionId}`);
        console.log(`  Repo: ${repo}`);
        console.log(`  Issue: #${issueNum}`);
        if (options.workspace) {
          console.log(`  Workspace: ${options.workspace}`);
        }
        console.log('');
        formatInfo('Use this session ID to resume Cursor chat for this issue.');
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        formatError(msg);
        process.exit(1);
      }
    });

  sessionCmd
    .command('get')
    .description('Get or create session ID for an issue')
    .requiredOption('--repo <repo>', 'GitHub repo (owner/repo)')
    .requiredOption('--issue <number>', 'Issue number', (v: string) => parseInt(v, 10))
    .option('--json', 'Output as JSON only')
    .action(async (options: { repo: string; issue: number; json?: boolean }) => {
      try {
        const repo = options.repo.trim();
        const issueNum = options.issue;
        if (isNaN(issueNum) || issueNum < 1) {
          formatError('--issue must be a positive number');
          process.exit(1);
        }

        let sessionId = await sessionManager.getSessionId(repo, issueNum);
        const isNew = !sessionId;
        if (!sessionId) {
          sessionId = randomUUID();
          await sessionManager.saveSession(repo, issueNum, sessionId);
        }

        if (options.json) {
          console.log(JSON.stringify({ sessionId, isNew, repo, issueNum }));
          return;
        }

        formatSuccess(isNew ? 'Created new session' : 'Found existing session');
        console.log(`  Session ID: ${sessionId}`);
        console.log(`  Repo: ${repo}`);
        console.log(`  Issue: #${issueNum}`);
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        formatError(msg);
        process.exit(1);
      }
    });
}
