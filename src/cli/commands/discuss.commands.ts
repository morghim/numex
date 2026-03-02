/**
 * Discuss CLI Command
 * Top-level command for expert Q&A or multi-model agent debate,
 * backed by GitHub Discussions.
 */

import type { Command } from 'commander';
import inquirer from 'inquirer';
import { formatError, formatInfo, formatSection, formatSuccess } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { config } from '../../config/index.js';
import {
  runExpertDiscussion,
  runAgentDebate,
  type ExpertDiscussionResult,
} from '../../services/discuss.service.js';

/** Ask user if they want to add the result to a GitHub issue; if yes, instruct the agent to create it (no utils). */
async function promptAddToIssueAndRunAgent(
  repo: string,
  workspacePath: string,
  details: { title: string; body: string },
): Promise<void> {
  const { logger } = await import('../../utils/logger.js');
  logger.info('Discuss: prompting user to add result to GitHub issue', {
    repo,
    hasTitle: !!details.title?.length,
    stdinTTY: process.stdin.isTTY,
    stdoutTTY: process.stdout.isTTY,
  });
  let addToIssue: boolean;
  try {
    const answer = await inquirer.prompt<{ addToIssue: boolean }>([
      {
        type: 'confirm',
        name: 'addToIssue',
        message: 'Add this to a GitHub issue with all details?',
        default: false,
      },
    ]);
    addToIssue = answer.addToIssue;
    logger.info('Discuss: add-to-issue prompt result', { addToIssue });
  } catch (err) {
    logger.error('Discuss: add-to-issue prompt failed', { error: (err as Error).message });
    throw err;
  }
  if (!addToIssue) return;

  const prompt = `You are asked to create a new GitHub issue in the repository **${repo}** with the following content.
Use only your own tools (e.g. GitHub integration, MCP, or gh CLI) to create the issue. Do not use any application code or utils — you must perform the action yourself.

**Issue title:**
${details.title}

**Issue body (use as the full body of the new issue):**
${details.body}`;

  formatInfo('Asking agent to create GitHub issue...\n');
  const { container } = await import('../../container.js');
  await container.agentProcess.spawnAgentAndCollectResponse(prompt, workspacePath, {
    mode: 'ask',
    timeout: 120_000,
    model: config.model,
  });
  formatSuccess('Agent finished. Check the repo for the new issue if it was created.');
}

export function registerDiscussCommands(program: Command): void {
  program
    .command('discuss')
    .description(
      'Ask an expert agent about the workspace or run a multi-model debate (--agent). Results are posted as a GitHub Discussion.',
    )
    .argument('<topic>', 'Question or topic to discuss')
    .option('--workspace <path>', 'Workspace path (default: auto-detect)')
    .option('--repo <owner/repo>', 'GitHub repo (default: derived from workspace project)')
    .option('--agent', 'Enable multi-model debate mode')
    .option('--models <n>', 'Number of models for debate (--agent mode)', (v) => parseInt(v, 10))
    .option('--max-replies <n>', 'Max debate rounds (--agent mode)', (v) => parseInt(v, 10))
    .option('--model-pool <list>', 'Comma-separated model identifiers for debate (overrides DISCUSS_MODEL_POOL)')
    .option('--no-post', 'Do not create a GitHub Discussion (print only)')
    .action(
      async (
        topic: string,
        options: {
          workspace?: string;
          repo?: string;
          agent?: boolean;
          models?: number;
          maxReplies?: number;
          modelPool?: string;
          post?: boolean;
        },
      ) => {
        try {
          const workspacePath = options.workspace || (await selectProject());
          if (!workspacePath) {
            formatError('No project selected. Use --workspace <path> or run from a project directory.');
            process.exit(1);
          }

          let repo = options.repo?.trim();
          if (!repo) {
            try {
              const { container } = await import('../../container.js');
              const project = await container.projectService.getProjectByWorkspace(workspacePath);
              repo = project?.project.githubRepo ?? undefined;
            } catch {
              // non-fatal
            }
          }
          if (!repo) {
            formatError('Repo unknown. Use --repo <owner/repo> or run from a project with a configured GitHub repo.');
            process.exit(1);
          }

          const skipPost = options.post === false;

          if (options.agent) {
            await runAgentMode(topic, workspacePath, repo, {
              maxModels: options.models,
              maxReplies: options.maxReplies,
              modelPool: options.modelPool?.split(',').map((s) => s.trim()).filter(Boolean),
              skipPost,
            });
          } else {
            await runExpertMode(topic, workspacePath, repo, skipPost);
          }
        } catch (error: unknown) {
          formatError(error instanceof Error ? error.message : String(error));
          process.exit(1);
        }
      },
    );
}

// ── Expert mode (default) ───────────────────────────────────────────────────

async function runExpertMode(
  topic: string,
  workspacePath: string,
  repo: string,
  skipPost: boolean,
): Promise<void> {
  formatSection('Expert Discussion');
  formatInfo(`Workspace: ${workspacePath}`);
  formatInfo(`Topic: ${topic.substring(0, 80)}${topic.length > 80 ? '...' : ''}`);
  formatInfo('Analyzing workspace and asking agent...\n');

  let currentTopic = topic;
  let result: ExpertDiscussionResult;

  // Interactive follow-up loop
  // eslint-disable-next-line no-constant-condition
  while (true) {
    result = await runExpertDiscussion({
      topic: currentTopic,
      workspacePath,
      repo,
      skipPost,
    });

    if (!result.followUpQuestions?.length) break;

    console.log('\nThe agent needs more information:\n');
    console.log(result.summary);
    console.log('');

    const { answer } = await inquirer.prompt([
      {
        type: 'input',
        name: 'answer',
        message: 'Your answer (or "skip" to post as-is):',
      },
    ]);

    if (!answer || answer.toLowerCase() === 'skip') {
      // Re-run once more with skipPost=false so the discussion gets created
      if (!skipPost && !result.discussionUrl) {
        result = await runExpertDiscussion({
          topic: currentTopic,
          workspacePath,
          repo,
          skipPost: false,
        });
      }
      break;
    }

    currentTopic = `${topic}\n\nAdditional context from user:\n${answer}`;
    formatInfo('Re-running with additional context...\n');
  }

  console.log('\n--- Discussion Result ---\n');
  console.log(result!.summary);
  console.log('\n--- End ---\n');

  if (result!.discussionUrl) {
    formatSuccess(`GitHub Discussion: ${result!.discussionUrl}`);
  } else if (skipPost) {
    formatInfo('Skipped GitHub Discussion (--no-post).');
  }

  const issueTitle = topic.substring(0, 120) + (topic.length > 120 ? '...' : '');
  const issueBody = [
    `## Topic\n\n${topic}`,
    `\n## Expert summary\n\n${result!.summary}`,
    result!.discussionUrl ? `\n## Discussion\n\n${result!.discussionUrl}` : '',
  ].join('');
  await promptAddToIssueAndRunAgent(repo, workspacePath, { title: issueTitle, body: issueBody });
}

// ── Agent debate mode (--agent) ─────────────────────────────────────────────

async function runAgentMode(
  topic: string,
  workspacePath: string,
  repo: string,
  opts: {
    maxModels?: number;
    maxReplies?: number;
    modelPool?: string[];
    skipPost: boolean;
  },
): Promise<void> {
  formatSection('Agent Debate');
  formatInfo(`Workspace: ${workspacePath}`);
  formatInfo(`Topic: ${topic.substring(0, 80)}${topic.length > 80 ? '...' : ''}`);
  formatInfo(`Max models: ${opts.maxModels ?? config.discuss.maxModels}`);
  formatInfo(`Max replies: ${opts.maxReplies ?? config.discuss.maxReplies}\n`);

  const result = await runAgentDebate({
    topic,
    workspacePath,
    repo,
    maxModels: opts.maxModels,
    maxReplies: opts.maxReplies,
    modelPool: opts.modelPool,
    skipPost: opts.skipPost,
    onProgress: (msg) => formatInfo(msg),
  });

  console.log('\n--- Vote Results ---\n');
  console.log(result.summaryMarkdown);
  console.log('\n--- End ---\n');

  if (result.discussionUrl) {
    formatSuccess(`GitHub Discussion: ${result.discussionUrl}`);
  } else if (opts.skipPost) {
    formatInfo('Skipped GitHub Discussion (--no-post).');
  }

  const issueTitle = topic.substring(0, 120) + (topic.length > 120 ? '...' : '');
  const issueBody = [
    `## Topic\n\n${topic}`,
    `\n## Vote results\n\n${result.summaryMarkdown}`,
    result.discussionUrl ? `\n## Discussion\n\n${result.discussionUrl}` : '',
  ].join('');
  await promptAddToIssueAndRunAgent(repo, workspacePath, { title: issueTitle, body: issueBody });
}
