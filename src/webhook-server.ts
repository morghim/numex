/**
 * GitHub Webhook Server
 * Handles GitHub webhook events and manages agent sessions
 */

import express, { Request, Response } from 'express';
import { config } from './config';
import { sessionManager } from './services/session-manager';
import { workspaceSnapshot } from './services/workspace-snapshot';
import { githubService } from './services/github';
import { agentService } from './services/agent';
import { prReviewer } from './services/pr-reviewer';
import { createWriteStream } from 'fs';
import { join } from 'path';
import { taskService } from './services/task.service';
import { projectService } from './services/project.service';

// Simple console-to-file logger so webhook output is captured in one place
const logFilePath = process.env.LOG_FILE || join(process.cwd(), 'webhook.log');
const logStream = createWriteStream(logFilePath, { flags: 'a' });
const originalConsole = {
  log: console.log,
  info: console.info,
  warn: console.warn,
  error: console.error,
};

const formatArg = (value: any): string => {
  if (value instanceof Error) {
    return `${value.message} ${value.stack || ''}`.trim();
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

const writeLog = (level: 'log' | 'info' | 'warn' | 'error', args: any[]): void => {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] [${level.toUpperCase()}] ${args.map(formatArg).join(' ')}`;
  logStream.write(`${line}\n`);
  (originalConsole[level] || originalConsole.log).apply(console, args);
};

console.log = (...args: any[]) => writeLog('log', args);
console.info = (...args: any[]) => writeLog('info', args);
console.warn = (...args: any[]) => writeLog('warn', args);
console.error = (...args: any[]) => writeLog('error', args);

/**
 * Start Temporal agent coordination workflow for a GitHub issue.
 * Ensures a task exists for the issue, then starts the workflow.
 */
async function startAgentWorkflowForIssue(repo: string, issueNum: number, issue: any): Promise<string> {
  const workspacePath = config.workspacePath;

  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    throw new Error(`Project not found for workspace ${workspacePath}`);
  }
  if (!project.project.githubRepo) {
    throw new Error('GitHub repo not configured for this project');
  }

  // Find existing task by GitHub issue number
  const tasks = await taskService.getTasksByProject(workspacePath);
  let task = tasks.find((t) => t.githubIssueNumber === issueNum);

  // Create task if missing
  if (!task) {
    task = await taskService.createTask(workspacePath, {
      projectId: project.project.id,
      githubIssueNumber: issueNum,
      title: issue.title || `Issue #${issueNum}`,
      description: issue.body || '',
      state: 'BACKLOG',
      priority: 'MEDIUM',
      filesToModify: [],
      filesToRead: [],
      filesToIgnore: [],
      dependencies: [],
      blockers: [],
    });
  }

  const { createTemporalClient } = await import('./temporal/client');
  const { agentCoordinationWorkflow } = await import('./temporal/workflows');
  const { getTemporalConfig } = await import('./config/temporal.config');

  const temporalClient = await createTemporalClient();
  const temporalCfg = getTemporalConfig();
  const workflowId = `issue-${issueNum}-${Date.now()}`;

  await temporalClient.workflow.start(agentCoordinationWorkflow, {
    taskQueue: temporalCfg.taskQueue,
    workflowId,
    args: [
      {
        workspacePath,
        taskId: task.id,
        prompt: issue.body || issue.title || `Issue #${issueNum}`,
      },
    ],
  });

  return workflowId;
}

const app = express();
app.use(express.json());

/**
 * Handle new issue opened event
 */
async function handleIssueOpened(repo: string, issueNum: number, issue: any): Promise<void> {
  console.log(`🆕 Issue #${issueNum} opened. Initializing new Agent session...`);
  console.log(`📋 Repository: ${repo}`);
  console.log(`📋 Issue Title: ${issue.title}`);
  console.log(`📋 Issue Body: ${issue.body?.substring(0, 100) || '(empty)'}...`);

  // Verify workspace exists
  const workspaceExists = await workspaceSnapshot.verifyWorkspacePath();
  if (!workspaceExists) {
    console.warn(`⚠️ Original workspace path may not exist: ${config.workspacePath}`);
  }

  const prompt = `Task: ${issue.title}\nContext: ${issue.body || ''}`;

  try {
    console.log(`📝 Executing agent with prompt`);
    console.log(`📂 Creating snapshot workspace first (original repo will not be modified)`);

    // Create snapshot workspace FIRST before spawning agent
    // This ensures agent never touches the original repo
    console.log(`📸 Creating snapshot workspace BEFORE spawning agent...`);
    console.log(`📸 Source repo: ${config.workspacePath}`);
    
    const tempSnapshotPath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);
    console.log(`✅ Temporary snapshot created: ${tempSnapshotPath}`);
    
    // CRITICAL: Verify snapshot actually exists and has files
    try {
      const { promises: fs } = await import('fs');
      const snapshotExists = await fs.access(tempSnapshotPath).then(() => true).catch(() => false);
      if (!snapshotExists) {
        throw new Error(`CRITICAL: Snapshot was not created! Path does not exist: ${tempSnapshotPath}`);
      }
      
      // Check if snapshot has content (at least some files)
      const files = await fs.readdir(tempSnapshotPath);
      if (files.length === 0) {
        throw new Error(`CRITICAL: Snapshot is empty! No files copied to: ${tempSnapshotPath}`);
      }
      console.log(`✅ Snapshot verified: ${files.length} items in snapshot`);
    } catch (e) {
      console.error(`❌ Snapshot verification failed: ${e}`);
      throw e;
    }
    
    console.log(`🔐 Agent will run in snapshot, NOT in original repo: ${config.workspacePath}`);

    // Verify snapshot was created and is different from original
    if (tempSnapshotPath === config.workspacePath) {
      throw new Error('CRITICAL: Snapshot path equals original workspace path! This would modify the original repo!');
    }
    
    // Final verification: snapshot path must be in snapshots directory
    if (!tempSnapshotPath.includes('workspace-snapshots')) {
      console.warn(`⚠️ WARNING: Snapshot path is not in snapshots directory: ${tempSnapshotPath}`);
    }

    // Now spawn agent in the snapshot workspace (not original repo!)
    // The agent's cwd will be set to tempSnapshotPath, so it can only modify files in snapshot
    const { sessionId, process } = await agentService.spawnAgent(prompt, tempSnapshotPath, {
      onSessionId: async (sid) => {
        try {
          // Rename snapshot to include session ID
          const snapshotPath = await workspaceSnapshot.renameSnapshot(tempSnapshotPath, repo, issueNum, sid);
          console.log(`📸 Snapshot renamed with session ID: ${snapshotPath}`);

          // Save session with snapshot path
          await sessionManager.saveSession(repo, issueNum, sid, snapshotPath);
          console.log(`💾 Session ${sid} saved for ${repo}#${issueNum}`);
          console.log(`📸 Snapshot workspace: ${snapshotPath}`);

          // Verify
          const verifySid = await sessionManager.getSessionId(repo, issueNum);
          if (verifySid !== sid) {
            console.error(`❌ Session verification failed! Expected ${sid}, got ${verifySid}`);
          } else {
            console.log(`✅ Session verification passed for ${repo}#${issueNum}`);
          }

          const workspaceName = snapshotPath.split('/').pop() || 'workspace';
          console.log(`✅ Workspace running for session ${sid} in snapshot: ${workspaceName}`);
          const reply = `🤖 **Agent Started** in snapshot workspace \`${workspaceName}\`\nSession ID: \`${sid}\`\n\n✅ Workspace is running and ready (original repo is not modified). I have started working on this. You can reply here to give me more instructions!`;

          await githubService.postComment(repo, issueNum, reply);
        } catch (err) {
          console.error('❌ Error handling session:', err);
          await githubService.postErrorComment(repo, issueNum, err as Error);
        }
      },
      onError: async (error) => {
        await githubService.postErrorComment(repo, issueNum, error);
      },
    });

    // If session ID wasn't found in stream, try to get it from process exit
    if (!sessionId) {
      // Wait a bit for process to potentially output session ID
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Try to extract from any output or check if process is still running
      if (process.killed || process.exitCode !== null) {
        // Clean up temp snapshot if we couldn't get session ID
        await workspaceSnapshot.cleanup(tempSnapshotPath);
        throw new Error('No session_id found in agent output');
      }
    } else {
      // If we got session ID but rename didn't happen (shouldn't happen, but safety)
      // The onSessionId callback should have handled it, but just in case
      console.log(`✅ Agent running in snapshot workspace: ${tempSnapshotPath}`);
    }
  } catch (e: any) {
    console.error('❌ Error starting agent:', e);
    const errorMsg = e instanceof Error ? e.message : String(e);
    const errorDetails = e.stderr ? `\n\nError details:\n\`\`\`\n${e.stderr.substring(0, 500)}\n\`\`\`` : '';

    await githubService.postComment(
      repo,
      issueNum,
      `❌ **Error starting agent:**\n\n${errorMsg}${errorDetails}\n\nPlease check the server logs for more details.`
    );
  }
}

/**
 * Handle new comment added event
 */
async function handleIssueComment(repo: string, issueNum: number, comment: any): Promise<void> {
  console.log(`📥 Received comment event for ${repo}#${issueNum}`);
  console.log(`👤 Comment author: ${comment.user?.login || 'unknown'} (type: ${comment.user?.type || 'unknown'})`);
  console.log(`💬 Comment preview: ${(comment.body || '').substring(0, 100)}...`);

  // Prevent infinite loops (Don't respond to bots or our own ID tags)
  if (!comment) {
    console.log(`⏭️ Skipping: No comment object`);
    return;
  }

  // Check if comment is from a bot (more specific checks)
  const userLogin = comment.user?.login || '';
  const userType = comment.user?.type || '';
  
  const isBot = userType === 'Bot' || 
                userLogin.includes('[bot]') ||
                userLogin.endsWith('[bot]') ||
                userLogin === 'github-actions[bot]' ||
                userLogin === 'dependabot[bot]';
  
  // Also skip our own comments with session IDs (more specific)
  const commentBody = comment.body || '';
  const isOurComment = commentBody.includes('CURSOR_SID:') ||
                       (commentBody.includes('Session ID:') && commentBody.includes('Agent Started')) ||
                       (commentBody.includes('Agent Started') && commentBody.includes('snapshot workspace')) ||
                       (commentBody.includes('Agent Update:') && commentBody.includes('🤖')) ||
                       (commentBody.includes('Pull Request Created!') && commentBody.includes('Draft PR')) ||
                       commentBody.includes('⚠️ **Cannot create PR') ||
                       commentBody.includes('✅ **Pull Request Created!') ||
                       commentBody.includes('🔗 **Pull Request Created') ||
                       commentBody.includes('❌ **Error') ||
                       commentBody.includes('ℹ️ **No changes to create PR') ||
                       (commentBody.includes('**Error') && commentBody.includes('processing comment'));

  if (isBot) {
    console.log(`⏭️ Skipping bot comment from: ${userLogin} (type: ${userType})`);
    return;
  }

  if (isOurComment) {
    console.log(`⏭️ Skipping our own comment (contains agent markers)`);
    return;
  }

  console.log(`✅ Processing comment from: ${userLogin}`);
  console.log(`💬 New comment on #${issueNum}. Processing...`);

  // Check if user explicitly requested PR creation or other actions
  const commentText = comment.body?.toLowerCase() || '';
  const explicitPRRequest = commentText.includes('create pr') || 
                           commentText.includes('create pull request') ||
                           commentText.includes('make pr') ||
                           commentText.includes('open pr');
  
  // Check for review request
  const reviewRequest = commentText.includes('review pr') ||
                        commentText.includes('review pull request') ||
                        commentText.includes('please review');
  
  // Check for feature implementation request
  const implementRequest = commentText.includes('implement') ||
                          commentText.includes('add feature') ||
                          commentText.includes('build feature');
  
  // Check for bug fix request
  const fixBugRequest = commentText.includes('fix bug') ||
                       commentText.includes('fix issue') ||
                       commentText.includes('debug');

  try {
    // Get session ID from storage
    const sessionInfo = await sessionManager.getSessionInfo(repo, issueNum);

    if (!sessionInfo) {
      console.log(`⚠️ No session found for ${repo}#${issueNum}. Starting fresh.`);
      const allSessions = await sessionManager.loadSessions();
      console.log(`📊 All sessions in file: ${JSON.stringify(Object.keys(allSessions))}`);
    } else {
      console.log(`✅ Found session ${sessionInfo.sessionId} for ${repo}#${issueNum}`);
    }

    // Get snapshot workspace path for this session (if exists)
    const workspacePath = sessionInfo?.snapshotWorkspacePath || config.workspacePath;

    if (sessionInfo?.snapshotWorkspacePath) {
      console.log(`📸 Using snapshot workspace: ${sessionInfo.snapshotWorkspacePath}`);
      console.log(`✅ Original repo is protected - all changes happen in snapshot`);
    } else {
      console.log(`⚠️ No snapshot found, using original workspace: ${config.workspacePath}`);
      console.log(`⚠️ Note: Changes will affect the original repository!`);
    }

    // Handle explicit PR creation request
    if (explicitPRRequest) {
      console.log(`🔍 Explicit PR creation requested. Creating draft PR...`);
      
      // If no snapshot exists, we can't create PR from original repo (protected)
      if (!sessionInfo?.snapshotWorkspacePath) {
        await githubService.postComment(
          repo,
          issueNum,
          `⚠️ **Cannot create PR**\n\nNo snapshot workspace found for this issue. Please start working on the issue first, then request a PR.`
        );
        return;
      }
      
      try {
        const prInfo = await githubService.createDraftPullRequest(
          repo,
          issueNum,
          sessionInfo.snapshotWorkspacePath,
          {
            title: `[Draft] Fix for issue #${issueNum}`,
          }
        );
        
        if (prInfo) {
          await githubService.postComment(
            repo,
            issueNum,
            `✅ **Pull Request Created!**\n\nDraft PR #${prInfo.number} has been created: ${prInfo.url}\n\nThe PR is linked to this issue and ready for review.`
          );
          return; // Don't process as regular comment if it was just a PR request
        } else {
          await githubService.postComment(
            repo,
            issueNum,
            `ℹ️ **No changes to create PR**\n\nThere are no uncommitted changes in the workspace. Make some changes first, then request a PR.`
          );
          return;
        }
      } catch (prError: any) {
        console.error('❌ Error creating PR:', prError);
        await githubService.postErrorComment(repo, issueNum, prError);
        return;
      }
    }

    // Handle review request
    if (reviewRequest && sessionInfo?.snapshotWorkspacePath) {
      // Get PR number from comment or find associated PR
      const prMatch = comment.body?.match(/PR\s*#?(\d+)|pull\s*request\s*#?(\d+)/i);
      if (prMatch) {
        const prNumber = parseInt(prMatch[1] || prMatch[2], 10);
        console.log(`🔍 Reviewing PR #${prNumber}...`);
        
        const review = await prReviewer.reviewPullRequest(repo, prNumber, sessionInfo.snapshotWorkspacePath);
        await prReviewer.postReviewComments(repo, prNumber, review);
        
        await githubService.postComment(
          repo,
          issueNum,
          `✅ **PR Review Completed**\n\nReviewed PR #${prNumber}. ${review.approved ? 'Approved' : 'Needs changes'}.`
        );
        return;
      }
    }

    // Handle feature implementation request
    if (implementRequest && sessionInfo?.snapshotWorkspacePath) {
      const implementationPrompt = `Implement the following feature:\n\n${comment.body}\n\nPlease implement this feature following best practices.`;
      
      const responseText = await agentService.spawnAgentAndCollectResponse(implementationPrompt, workspacePath, {
        resumeSessionId: sessionInfo?.sessionId,
        timeout: 10 * 60 * 1000, // 10 minutes for implementation
      });

      await githubService.postComment(
        repo,
        issueNum,
        `🚀 **Feature Implementation Update:**\n\n${responseText.substring(0, 5000)}`
      );
      return;
    }

    // Handle bug fix request
    if (fixBugRequest && sessionInfo?.snapshotWorkspacePath) {
      const fixPrompt = `Fix the following bug/issue:\n\n${comment.body}\n\nPlease identify and fix the bug, then explain what was wrong and how you fixed it.`;
      
      const responseText = await agentService.spawnAgentAndCollectResponse(fixPrompt, workspacePath, {
        resumeSessionId: sessionInfo?.sessionId,
        timeout: 10 * 60 * 1000, // 10 minutes for bug fixing
      });

      await githubService.postComment(
        repo,
        issueNum,
        `🐛 **Bug Fix Update:**\n\n${responseText.substring(0, 5000)}`
      );
      return;
    }

    // Spawn agent and collect response
    const responseText = await agentService.spawnAgentAndCollectResponse(comment.body, workspacePath, {
      resumeSessionId: sessionInfo?.sessionId,
      timeout: 5 * 60 * 1000, // 5 minutes
    });

    if (!responseText || !responseText.trim()) {
      throw new Error('Agent returned empty response');
    }

    // If this was a new session, create snapshot and save it
    if (!sessionInfo) {
      // Try to extract session ID from output (some agents might include it)
      const sessionMatch = responseText.match(/session[_\s-]?id[:\s]+([a-zA-Z0-9-]+)/i);
      if (sessionMatch && sessionMatch[1]) {
        const newSid = sessionMatch[1];
        // Create snapshot workspace for new session
        const snapshotPath = await workspaceSnapshot.createSnapshot(repo, issueNum, newSid);
        await sessionManager.saveSession(repo, issueNum, newSid, snapshotPath);
        console.log(`💾 Saved new session ${newSid} for ${repo}#${issueNum} from agent output`);
        console.log(`📸 Snapshot workspace created: ${snapshotPath}`);
      } else {
        console.log(`⚠️ Could not extract session ID from agent output for ${repo}#${issueNum}`);
      }
    }

    // Truncate response if it's too long for a single GitHub comment
    const maxLength = 50000;
    let briefResponse = responseText.trim();
    console.log(`📤 Agent response length: ${briefResponse.length}`);
    if (briefResponse.length > maxLength) {
      briefResponse =
        briefResponse.substring(0, maxLength) +
        `\n\n... (truncated, ${responseText.length - maxLength} more characters)`;
    }

    const reply = `🤖 **Agent Update:**\n\n${briefResponse}`;
    console.log(`📝 Posting response to GitHub (${briefResponse.length} chars)`);
    await githubService.postComment(repo, issueNum, reply);
    console.log(`✅ Posted agent response to Issue #${issueNum}`);

    // Intelligent PR creation: Check if agent response or user comment indicates PR should be created
    const shouldCreatePR = githubService.shouldCreatePR(responseText, comment.body);
    if (shouldCreatePR && sessionInfo?.snapshotWorkspacePath) {
      console.log(`🔍 Detected PR creation request. Creating draft PR...`);
      try {
        const prInfo = await githubService.createDraftPullRequest(
          repo,
          issueNum,
          sessionInfo.snapshotWorkspacePath,
          {
            title: `[Draft] Fix for issue #${issueNum}`,
          }
        );
        
        if (prInfo) {
          console.log(`✅ Draft PR created: ${prInfo.url}`);
        } else {
          console.log(`ℹ️ PR creation skipped (no changes or PR already exists)`);
        }
      } catch (prError: any) {
        console.error('❌ Error creating PR (non-fatal):', prError);
        // Don't fail the whole process if PR creation fails
        await githubService.postComment(
          repo,
          issueNum,
          `⚠️ **Note:** Could not create pull request automatically. Error: ${prError.message}\n\nYou can create a PR manually from the snapshot workspace.`
        );
      }
    }
  } catch (err: any) {
    console.error('❌ Error processing comment:', err);
    const errorMsg = err instanceof Error ? err.message : String(err);
    const errorDetails = err.stderr ? `\n\nError details:\n\`\`\`\n${err.stderr.substring(0, 500)}\n\`\`\`` : '';
    const stdoutPreview = err.stdout ? `\n\nOutput preview:\n\`\`\`\n${err.stdout.substring(0, 200)}\n\`\`\`` : '';

    await githubService.postComment(
      repo,
      issueNum,
      `❌ **Error processing comment:**\n\n${errorMsg}${errorDetails}${stdoutPreview}\n\nPlease check the server logs for more details.`
    );
  }
}

/**
 * Handle pull request events
 */
async function handlePullRequest(repo: string, pr: any, action: string): Promise<void> {
  console.log(`🔀 PR #${pr.number} - Action: ${action}`);
  console.log(`📋 PR Title: ${pr.title}`);
  console.log(`📋 PR State: ${pr.state}`);

  try {
    // Try to find associated issue from PR body or title
    const prBody = pr.body || '';
    const issueMatch = prBody.match(/issue\s*#?(\d+)|fixes?\s*#?(\d+)|closes?\s*#?(\d+)/i);
    const issueNum = issueMatch ? parseInt(issueMatch[1] || issueMatch[2] || issueMatch[3], 10) : null;
    
    // Get snapshot workspace (use PR number if no issue found)
    const identifier = issueNum || pr.number;
    const sessionInfo = issueNum ? await sessionManager.getSessionInfo(repo, issueNum) : null;
    const workspacePath = sessionInfo?.snapshotWorkspacePath || config.workspacePath;

    // Handle different PR actions
    if (action === 'opened' || action === 'synchronize') {
      // Check if review is requested
      const commentBody = pr.body || '';
      const reviewRequested = commentBody.toLowerCase().includes('review') ||
                             commentBody.toLowerCase().includes('please review') ||
                             commentBody.toLowerCase().includes('@opencode');

      if (reviewRequested || action === 'opened') {
        console.log(`🔍 Review requested for PR #${pr.number}`);
        
        // Perform intelligent PR review
        const review = await prReviewer.reviewPullRequest(repo, pr.number, workspacePath);
        
        // Post review comments
        await prReviewer.postReviewComments(repo, pr.number, review);
        
        console.log(`✅ PR review completed for #${pr.number}`);
      }
    }

    // Handle feature implementation request
    if (action === 'opened' && pr.body?.toLowerCase().includes('implement')) {
      console.log(`🚀 Feature implementation requested for PR #${pr.number}`);
      
      const implementationPrompt = await prReviewer.implementFeature(repo, pr.number, workspacePath);
      
      // Use agent to implement
      if (sessionInfo?.sessionId) {
        const responseText = await agentService.spawnAgentAndCollectResponse(
          implementationPrompt as string,
          workspacePath,
          {
            resumeSessionId: sessionInfo.sessionId,
            timeout: 10 * 60 * 1000, // 10 minutes for implementation
          }
        );

        // Post implementation update to PR
        await githubService.postPRComment(
          repo,
          pr.number,
          `🤖 **Implementation Update:**\n\n${responseText.substring(0, 5000)}`
        );
      } else if (issueNum) {
        // Post to associated issue
        await githubService.postComment(
          repo,
          issueNum,
          `🚀 **Feature Implementation Started**\n\nWorking on implementing feature from PR #${pr.number}...`
        );
      }
    }

    // Handle bug fix request
    if (action === 'opened' && pr.body?.toLowerCase().includes('fix bug')) {
      console.log(`🐛 Bug fix requested for PR #${pr.number}`);
      
      const review = await prReviewer.reviewPullRequest(repo, pr.number, workspacePath);
      
      if (review.bugsFound.length > 0) {
        // Auto-fix bugs
        await prReviewer.autoFixBugs(repo, pr.number, workspacePath, review.bugsFound);
        
        await githubService.postPRComment(
          repo,
          pr.number,
          `🔧 **Auto-fixed ${review.bugsFound.length} bugs**\n\nPlease review the changes and commit if acceptable.`
        );
      }
    }
  } catch (err: any) {
    console.error('❌ Error handling PR:', err);
    await githubService.postErrorComment(repo, pr.number, err);
  }
}

/**
 * Handle PR review comments
 */
async function handlePRReview(repo: string, pr: any, reviewData: any): Promise<void> {
  console.log(`💬 PR Review comment on PR #${pr.number}`);
  
  try {
    const comment = reviewData.comment || reviewData.review;
    if (!comment) return;

    // Check if review requests changes or implementation
    const body = comment.body?.toLowerCase() || '';
    
    if (body.includes('implement') || body.includes('add feature')) {
      console.log(`🚀 Feature implementation requested via review comment`);
      // Similar to handlePullRequest implementation logic
    }

    if (body.includes('fix') || body.includes('bug')) {
      console.log(`🐛 Bug fix requested via review comment`);
      // Similar to handlePullRequest bug fix logic
    }
  } catch (err: any) {
    console.error('❌ Error handling PR review:', err);
  }
}

/**
 * Main webhook handler
 */
app.post('/github/event', async (req: Request, res: Response) => {
  try {
    const event = req.headers['x-github-event'] || req.headers['X-GitHub-Event'];
    const { action, issue, comment, repository } = req.body || {};

    console.log(`📥 Received webhook event: ${event || '(none)'}`);
    console.log(`📥 Action: ${action || '(none)'}`);
    console.log(`📥 Repository: ${repository?.full_name || '(none)'}`);
    console.log(`📥 Issue number: ${issue?.number || '(none)'}`);

    // 1. Handle GitHub Ping
    if (event === 'ping' || event?.toLowerCase() === 'ping') {
      const deliveryId = req.headers['x-github-delivery'] || req.headers['X-GitHub-Delivery'];
      const hookId = req.headers['x-github-hook-id'] || req.headers['X-GitHub-Hook-ID'];
      console.log('✅ GitHub connection verified.');
      console.log(`📦 Delivery ID: ${deliveryId || '(none)'}`);
      console.log(`🔗 Hook ID: ${hookId || '(none)'}`);
      res.status(200).send('pong');
      return;
    }

  const repo = repository?.full_name;
  const pullRequest = req.body?.pull_request;

  // Handle pull request events
  if (event === 'pull_request') {
    console.log(`📥 Received pull_request event: ${action}`);
    res.status(202).send('Processing PR event...');
    
    if (pullRequest && repo) {
      handlePullRequest(repo, pullRequest, action).catch((err) => {
        console.error('❌ Unhandled error in handlePullRequest:', err);
      });
    }
    return;
  }

  // Handle PR review comments
  if (event === 'pull_request_review_comment' || event === 'pull_request_review') {
    console.log(`📥 Received PR review event: ${action}`);
    res.status(202).send('Processing PR review...');
    
    if (pullRequest && repo) {
      handlePRReview(repo, pullRequest, req.body).catch((err) => {
        console.error('❌ Unhandled error in handlePRReview:', err);
      });
    }
    return;
  }

  // Defensive check: Ensure we have the minimum required data for issue events
  if (!repository || !issue) {
    console.log(`⚠️ Event ignored: missing repository (${!!repository}) or issue (${!!issue})`);
    return res.status(200).send('Event ignored (missing repository/issue data).');
  }

  const issueNum = issue.number;
  console.log(`✅ Processing event for ${repo}#${issueNum}`);

  // 2. ON NEW ISSUE CREATED
  if (event === 'issues' && action === 'opened') {
    console.log(`ℹ️ Issue opened ${repo}#${issueNum} - waiting for readiness label (ready/agent:ready/ready:agent).`);
    res.status(200).send('Issue opened; waiting for readiness label.');
    return;
  }

  // 2b. ON ISSUE LABELED (trigger agent when specific label applied)
  if (event === 'issues' && action === 'labeled') {
    const labelName = req.body?.label?.name?.toLowerCase() || '';
    console.log(`🏷️ Issue labeled: ${labelName}`);

    // Define trigger labels
    const triggerLabels = ['ready', 'agent:ready', 'ready:agent'];
    const isTrigger = triggerLabels.some((lbl) => labelName === lbl);

    if (!isTrigger) {
      console.log(`ℹ️ Label ${labelName} is not a trigger label; skipping.`);
      return res.status(200).send('Label not a trigger.');
    }

    res.status(202).send('Starting agent workflow from label...');
    startAgentWorkflowForIssue(repo, issueNum, issue)
      .then(async (workflowId) => {
        try {
          await githubService.postComment(
            repo,
            issueNum,
            `🤖 **Agent Workflow Started**\n\nWorkflow ID: \`${workflowId}\`\nLabel: \`${labelName}\``
          );
        } catch (commentError) {
          console.warn('⚠️ Could not post start comment:', commentError);
        }
      })
      .catch(async (err) => {
        console.error('❌ Unhandled error starting workflow (labeled):', err);
        await githubService.postErrorComment(repo, issueNum, err as Error);
      });
    return;
  }

  // 3. ON NEW COMMENT ADDED
  if (event === 'issue_comment' && action === 'created') {
    console.log(`📨 Received issue_comment event: ${action} for ${repo}#${issueNum}`);
    res.status(202).send('Updating agent...');
    // Process asynchronously
    handleIssueComment(repo, issueNum, comment).catch((err) => {
      console.error('❌ Unhandled error in handleIssueComment:', err);
      console.error('Error stack:', err.stack);
    });
    return;
  }

    // Unknown event type
    console.log(`⚠️ Unknown event type: ${event}`);
    res.status(200).send('Event type not handled.');
  } catch (error: any) {
    console.error('❌ Error handling webhook:', error);
    res.status(500).json({ error: 'Internal server error', message: error.message });
  }
});

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    workspace: config.workspacePath,
    snapshotsDir: config.snapshotsDir,
    sessionsFile: config.sessionsFile,
    timestamp: new Date().toISOString(),
  });
});

// 404 handler must be after all routes
app.use((req: Request, res: Response) => {
  console.log(`⚠️ 404 - Route not found: ${req.method} ${req.path}`);
  res.status(404).json({ error: 'Not found', path: req.path });
});

/**
 * Start the webhook server
 */
export async function startServer(): Promise<void> {
  return new Promise((resolve) => {
    app.listen(config.port, async () => {
      console.log(`🚀 Agent Bridge Active`);
      console.log(`📂 Original Workspace: ${config.workspacePath}`);
      console.log(`📸 Snapshots Directory: ${config.snapshotsDir}`);
      console.log(`💾 Sessions file: ${config.sessionsFile}`);
      console.log(`📡 Listening on http://localhost:${config.port}/github/event`);
      console.log(`❤️  Health check: http://localhost:${config.port}/health`);
      console.log(`✅ Workspace snapshots will be created to protect original repo`);

      // Ensure snapshots directory exists
      try {
        const { promises: fs } = await import('fs');
        await fs.mkdir(config.snapshotsDir, { recursive: true });
        console.log(`✅ Snapshots directory ready: ${config.snapshotsDir}`);
      } catch (e) {
        console.error(`❌ Error creating snapshots directory: ${e}`);
      }

      // Initialize sessions file
      await sessionManager.initialize();

      resolve();
    });
  });
}

// Note: This file is meant to be imported, not run directly
// Use src/webhook.ts as the entry point instead
