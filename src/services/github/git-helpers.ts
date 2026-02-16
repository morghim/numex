/**
 * Git/workspace helpers used by GitHub service
 */

import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import { execCommand, escapeShell } from '../../utils/shell.js';
import { buildGitRemoteUrl } from './common.js';

export async function ensureOriginRemote(repo: string, workspacePath: string): Promise<void> {
  try {
    const remoteResult = await execCommand(`cd ${escapeShell(workspacePath)} && git remote get-url origin`);
    const remoteUrl = remoteResult.stdout.trim();
    if (remoteUrl) logger.info(`🔗 Remote origin: ${remoteUrl.includes('@') ? 'https://***@github.com/...' : remoteUrl}`);
    return;
  } catch {
    const remoteUrl = buildGitRemoteUrl(repo, config.githubToken);
    const logUrl = config.githubToken ? `https://***@github.com/${repo}.git` : remoteUrl;
    logger.info(`⚠️ No remote configured, setting to: ${logUrl}`);
    await execCommand(
      `cd ${escapeShell(workspacePath)} && git remote add origin ${escapeShell(remoteUrl)} || git remote set-url origin ${escapeShell(remoteUrl)}`
    );
  }
}

export async function checkoutRemoteBranch(workspacePath: string, branchName: string): Promise<void> {
  await execCommand(`cd ${escapeShell(workspacePath)} && git fetch origin ${escapeShell(branchName)}`);

  let stashed = false;
  try {
    const statusResult = await execCommand(`cd ${escapeShell(workspacePath)} && git status --porcelain`);
    if (statusResult.stdout.trim()) {
      logger.info(`📦 Stashing uncommitted changes before checkout to ${branchName}...`);
      await execCommand(
        `cd ${escapeShell(workspacePath)} && git stash push -u -m ${escapeShell(`auto-stash before checkout ${branchName}`)}`
      );
      stashed = true;
    }
  } catch (e: unknown) {
    logger.warn(`⚠️ Could not stash changes: ${(e as Error).message}`);
  }

  try {
    await execCommand(`cd ${escapeShell(workspacePath)} && git checkout ${escapeShell(branchName)}`);
  } catch {
    await execCommand(
      `cd ${escapeShell(workspacePath)} && git checkout -B ${escapeShell(branchName)} ${escapeShell(`origin/${branchName}`)}`
    );
  }

  if (stashed) {
    try {
      logger.info(`📦 Restoring stashed changes on branch ${branchName}...`);
      await execCommand(`cd ${escapeShell(workspacePath)} && git stash pop`);
    } catch (e: unknown) {
      logger.warn(`⚠️ Could not pop stash (may have conflicts): ${(e as Error).message}`);
    }
  }

  try {
    await execCommand(`cd ${escapeShell(workspacePath)} && git pull --rebase origin ${escapeShell(branchName)}`);
  } catch (e: unknown) {
    logger.warn(`⚠️ Could not rebase from origin/${branchName}: ${(e as Error).message}`);
  }
}

export async function hasGitUserEmail(): Promise<boolean> {
  try {
    const result = await execCommand('git config --global --get user.email');
    return result.stdout.trim().length > 0;
  } catch {
    return false;
  }
}

export async function hasGitUserName(): Promise<boolean> {
  try {
    const result = await execCommand('git config --global --get user.name');
    return result.stdout.trim().length > 0;
  } catch {
    return false;
  }
}

export async function getGitUserEmail(): Promise<string | null> {
  try {
    const result = await execCommand('git config --global --get user.email');
    const email = result.stdout.trim();
    return email || null;
  } catch {
    return null;
  }
}

export async function getGitUserName(): Promise<string | null> {
  try {
    const result = await execCommand('git config --global --get user.name');
    const name = result.stdout.trim();
    return name || null;
  } catch {
    return null;
  }
}

export async function ensureGitUserConfig(): Promise<void> {
  const emailSet = await hasGitUserEmail();
  const nameSet = await hasGitUserName();

  const envEmail = process.env.GIT_USER_EMAIL || process.env.GIT_EMAIL;
  const envName = process.env.GIT_USER_NAME || process.env.GIT_NAME;

  if (!emailSet) {
    if (envEmail) {
      logger.info(`📧 Setting git user.email from environment: ${envEmail}`);
      await execCommand(`git config --global user.email ${escapeShell(envEmail)}`);
    } else {
      const defaultEmail = 'agent@opencode.dev';
      logger.info(`⚠️ Git user.email not configured and no GIT_USER_EMAIL env var found. Setting default: ${defaultEmail}`);
      await execCommand(`git config --global user.email ${escapeShell(defaultEmail)}`);
    }
  } else {
    const currentEmail = await getGitUserEmail();
    logger.info(`✅ Git user.email already configured: ${currentEmail}`);
  }

  if (!nameSet) {
    if (envName) {
      logger.info(`👤 Setting git user.name from environment: ${envName}`);
      await execCommand(`git config --global user.name ${escapeShell(envName)}`);
    } else {
      const defaultName = 'OpenCode Agent';
      logger.info(`⚠️ Git user.name not configured and no GIT_USER_NAME env var found. Setting default: ${defaultName}`);
      await execCommand(`git config --global user.name ${escapeShell(defaultName)}`);
    }
  } else {
    const currentName = await getGitUserName();
    logger.info(`✅ Git user.name already configured: ${currentName}`);
  }
}

export async function hasUncommittedChanges(workspacePath: string): Promise<boolean> {
  try {
    const cmd = `cd ${escapeShell(workspacePath)} && git status --porcelain`;
    const result = await execCommand(cmd);
    return result.stdout.trim().length > 0;
  } catch (e: unknown) {
    logger.warn(`⚠️ Could not check git status: ${(e as Error).message}`);
    return false;
  }
}

export async function getChangedFiles(workspacePath: string): Promise<string[]> {
  try {
    const cmd = `cd ${escapeShell(workspacePath)} && git status --porcelain`;
    const result = await execCommand(cmd);
    const lines = result.stdout.trim().split('\n').filter((line) => line.length > 0);

    const files: string[] = [];
    for (const line of lines) {
      if (line.length < 3) continue;

      if (line.startsWith('R ')) {
        const match = line.match(/R\s+.*?->\s+(.+)$/);
        if (match?.[1]) files.push(match[1].trim());
      } else {
        const parts = line.substring(3).trim();
        if (parts.includes(' -> ')) {
          const renamed = parts.split(' -> ')[1];
          files.push(renamed.trim());
        } else {
          files.push(parts);
        }
      }
    }

    const uniqueFiles = Array.from(new Set(files.filter((f) => f && f.length > 0)));
    logger.info(`📋 Found ${uniqueFiles.length} changed files`);
    return uniqueFiles;
  } catch (e: unknown) {
    logger.warn(`⚠️ Could not get changed files: ${(e as Error).message}`);
    try {
      const diffCmd = `cd ${escapeShell(workspacePath)} && git diff --name-only HEAD`;
      const diffResult = await execCommand(diffCmd);
      const diffFiles = diffResult.stdout.trim().split('\n').filter((f) => f && f.length > 0);
      logger.info(`📋 Found ${diffFiles.length} changed files (via git diff)`);
      return diffFiles;
    } catch (fallbackError: unknown) {
      logger.warn(`⚠️ Fallback also failed: ${(fallbackError as Error).message}`);
      return [];
    }
  }
}
