/**
 * Command Run Service
 * Idempotency + tracking for comment-triggered commands.
 */
 
import * as path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { ProjectRepository } from '../database/repositories/project.repository.js';
import { CommandRunRepository, type CommandRun, type CommandType, type CommandTargetType } from '../database/repositories/command-run.repository.js';
 
export type CommandRunState = 'processing' | 'done' | 'failed';
 
export function buildCommandKey(repo: string, targetType: CommandTargetType, targetNumber: number, command: CommandType): string {
  return `${repo}:${targetType}:${targetNumber}:${command}`;
}

/**
 * Canonical command for idempotency key (Issue #90).
 * /proceed-to-plan reuses the same command-run key as /plan so we do not start duplicate planning unless force.
 */
export function getCommandKeyCommand(command: CommandType): CommandType {
  return command === '/proceed-to-plan' ? '/plan' : command;
}
 
export class CommandRunService {
  private async resolveProjectId(dbManager: ReturnType<typeof createProjectDatabase>, workspacePath: string): Promise<string> {
    const projectRepo = new ProjectRepository(dbManager);
    const projects = projectRepo.getAll();
 
    const resolvedWorkspacePath = path.resolve(workspacePath);
    const project = projects.find((p: any) => path.resolve(p.workspacePath) === resolvedWorkspacePath);
    if (!project) {
      throw new Error(`Project not found for workspace path: ${workspacePath}`);
    }
    return project.id;
  }
 
  async getByKey(workspacePath: string, commandKey: string): Promise<CommandRun | null> {
    const dbManager = createProjectDatabase(path.resolve(workspacePath));
    await dbManager.initialize();
    try {
      const repo = new CommandRunRepository(dbManager);
      return repo.getByCommandKey(commandKey);
    } finally {
      dbManager.close();
    }
  }
 
  async start(workspacePath: string, input: {
    repo: string;
    targetType: CommandTargetType;
    targetNumber: number;
    command: CommandType;
    sourceCommentId?: string | null;
    sourceCommentUrl?: string | null;
    commandKeyOverride?: string;
    forceNew?: boolean;
  }): Promise<CommandRun> {
    const resolved = path.resolve(workspacePath);
    const dbManager = createProjectDatabase(resolved);
    await dbManager.initialize();
    try {
      const projectId = await this.resolveProjectId(dbManager, resolved);
      const repo = new CommandRunRepository(dbManager);
      const commandKey = input.commandKeyOverride || buildCommandKey(input.repo, input.targetType, input.targetNumber, input.command);
 
      if (!input.forceNew) {
        const existing = repo.getByCommandKey(commandKey);
        if (existing) return existing;
      }
 
      return repo.create({
        projectId,
        repo: input.repo,
        targetType: input.targetType,
        targetNumber: input.targetNumber,
        command: input.command,
        commandKey,
        sourceCommentId: input.sourceCommentId ?? null,
        sourceCommentUrl: input.sourceCommentUrl ?? null,
        status: 'processing',
      });
    } finally {
      dbManager.close();
    }
  }

  async getRecentByTarget(workspacePath: string, input: {
    repo: string;
    targetType: CommandTargetType;
    targetNumber: number;
    limit?: number;
  }): Promise<CommandRun[]> {
    const dbManager = createProjectDatabase(path.resolve(workspacePath));
    await dbManager.initialize();
    try {
      const repo = new CommandRunRepository(dbManager);
      return repo.getRecentByTarget(input);
    } finally {
      dbManager.close();
    }
  }

  async getRecentByTargetAndCommand(workspacePath: string, input: {
    repo: string;
    targetType: CommandTargetType;
    targetNumber: number;
    command: CommandType;
    limit?: number;
  }): Promise<CommandRun[]> {
    const dbManager = createProjectDatabase(path.resolve(workspacePath));
    await dbManager.initialize();
    try {
      const repo = new CommandRunRepository(dbManager);
      return repo.getRecentByTargetAndCommand(input);
    } finally {
      dbManager.close();
    }
  }
 
  async markDone(workspacePath: string, commandKey: string, result: { url?: string | null; json?: Record<string, any> | null }): Promise<CommandRun | null> {
    const dbManager = createProjectDatabase(path.resolve(workspacePath));
    await dbManager.initialize();
    try {
      const repo = new CommandRunRepository(dbManager);
      return repo.updateStatusByKey(commandKey, {
        status: 'done',
        resultUrl: result.url ?? null,
        resultJson: result.json ?? null,
      });
    } finally {
      dbManager.close();
    }
  }
 
  async markFailed(workspacePath: string, commandKey: string, error: { message: string; details?: any }): Promise<CommandRun | null> {
    const dbManager = createProjectDatabase(path.resolve(workspacePath));
    await dbManager.initialize();
    try {
      const repo = new CommandRunRepository(dbManager);
      return repo.updateStatusByKey(commandKey, {
        status: 'failed',
        resultUrl: null,
        resultJson: {
          error: error.message,
          details: error.details,
        },
      });
    } finally {
      dbManager.close();
    }
  }
}
 
export const commandRunService = new CommandRunService();

