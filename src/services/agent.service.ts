/**
 * Agent Service
 * Business logic for agent management and matching
 */

import { createProjectDatabase } from '../database/db.js';
import { AgentRepository, Agent, CreateAgentInput } from '../database/repositories/agent.repository.js';
import { TaskRepository, Task } from '../database/repositories/task.repository.js';
import { mapWorkspacePath } from '../utils/workspace-path.js';
import { subagentService } from './subagent.service.js';

export interface AgentMatchResult {
  agent: Agent | null;
  score: number;
  reason: string;
}

export class AgentService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    return createProjectDatabase(workspacePath);
  }

  /**
   * Normalize workspace path and find project
   * Handles path resolution, realpath, and Docker path mapping
   */
  private async findProjectByWorkspacePath(
    projectRepo: any,
    workspacePath: string
  ): Promise<any> {
    const path = await import('path');
    const fs = await import('fs/promises');
    
    // First, apply workspace path mapping (for Docker containers)
    const mappedPath = mapWorkspacePath(workspacePath);
    
    // Resolve to absolute path
    const resolvedWorkspacePath = path.isAbsolute(mappedPath)
      ? mappedPath
      : path.resolve(process.cwd(), mappedPath);
    
    // Get real path (resolves symlinks)
    const normalizedWorkspacePath = await fs.realpath(resolvedWorkspacePath).catch(() => resolvedWorkspacePath);
    
    const projects = projectRepo.getAll();
    
    // Try exact match first (original, mapped, resolved, normalized)
    let project = projects.find((p: any) => 
      p.workspacePath === workspacePath ||
      p.workspacePath === mappedPath ||
      p.workspacePath === resolvedWorkspacePath ||
      p.workspacePath === normalizedWorkspacePath
    );
    
    // If not found, try matching by resolving each project's path
    if (!project) {
      project = projects.find((p: any) => {
        try {
          const resolvedP = path.isAbsolute(p.workspacePath)
            ? p.workspacePath
            : path.resolve(process.cwd(), p.workspacePath);
          const normalizedP = path.normalize(resolvedP);
          const normalizedInput = path.normalize(normalizedWorkspacePath);
          return normalizedP === normalizedInput;
        } catch {
          return false;
        }
      });
    }
    
    // Additional fallback: compare well-known mapped candidates without repo-specific assumptions.
    if (!project) {
      const candidatePaths = new Set<string>();
      candidatePaths.add(workspacePath);
      candidatePaths.add(mappedPath);
      candidatePaths.add(resolvedWorkspacePath);
      candidatePaths.add(normalizedWorkspacePath);

      if (process.env.WORKSPACE_PATH) {
        candidatePaths.add(process.env.WORKSPACE_PATH);
      }

      const repoName = path.basename(normalizedWorkspacePath);
      if (repoName && process.env.WORKSPACES_DIR) {
        candidatePaths.add(path.join(process.env.WORKSPACES_DIR, repoName));
      }

      project = projects.find((p: any) => {
        try {
          const projectResolved = path.normalize(
            path.isAbsolute(p.workspacePath)
              ? p.workspacePath
              : path.resolve(process.cwd(), p.workspacePath)
          );
          return Array.from(candidatePaths).some((candidate) => {
            const normalizedCandidate = path.normalize(
              path.isAbsolute(candidate)
                ? candidate
                : path.resolve(process.cwd(), candidate)
            );
            return projectResolved === normalizedCandidate;
          });
        } catch {
          return false;
        }
      });

      if (!project && process.env.WORKSPACE_PATH) {
        const configuredWorkspace = path.normalize(path.resolve(process.env.WORKSPACE_PATH));
        project = projects.find((p: any) => {
          try {
            const projectResolved = path.normalize(
              path.isAbsolute(p.workspacePath)
                ? p.workspacePath
                : path.resolve(process.cwd(), p.workspacePath)
            );
            return projectResolved === configuredWorkspace;
          } catch {
            return false;
          }
        });
      }
    }
    
    return project;
  }

  /**
   * Get all agents for a project
   */
  async getAgents(workspacePath: string, enabledOnly = true): Promise<Agent[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const agentRepo = new AgentRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Find project using normalized path matching
      const project = await this.findProjectByWorkspacePath(projectRepo, workspacePath);
      
      if (!project) {
        return [];
      }

      return agentRepo.getByProject(project.id, enabledOnly);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get agent by ID
   */
  async getAgent(workspacePath: string, agentId: string): Promise<Agent | null> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const agentRepo = new AgentRepository(dbManager);
      return agentRepo.getById(agentId);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Get agent by type
   */
  async getAgentByType(workspacePath: string, type: string): Promise<Agent | null> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const agentRepo = new AgentRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Find project using normalized path matching
      const project = await this.findProjectByWorkspacePath(projectRepo, workspacePath);
      if (!project) {
        return null;
      }

      return agentRepo.getByProjectAndType(project.id, type);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Determine if task should use subagents
   */
  shouldUseSubagents(task: Task, complexityThreshold: number = 5): boolean {
    return subagentService.shouldUseSubagents(task, complexityThreshold);
  }

  /**
   * Match task to best agent
   */
  async matchAgentToTask(workspacePath: string, task: Task): Promise<AgentMatchResult> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const agentRepo = new AgentRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Find project using normalized path matching
      const project = await this.findProjectByWorkspacePath(projectRepo, workspacePath);
      
      if (!project) {
        // Enhanced error message with diagnostic info
        const path = await import('path');
        const mappedPath = mapWorkspacePath(workspacePath);
        const resolvedPath = path.isAbsolute(mappedPath)
          ? mappedPath
          : path.resolve(process.cwd(), mappedPath);
        
        return {
          agent: null,
          score: 0,
          reason: `Project not found for workspace path: ${workspacePath} (mapped: ${mappedPath}, resolved: ${resolvedPath})`,
        };
      }

      const agents = agentRepo.getByProject(project.id, true); // Only enabled agents

      if (agents.length === 0) {
        return {
          agent: null,
          score: 0,
          reason: 'No agents available',
        };
      }

      // Match agents based on file patterns and labels
      const matches: Array<{ agent: Agent; score: number; reason: string }> = [];

      for (const agent of agents) {
        let score = 0;
        const reasons: string[] = [];

        // Check file patterns
        const taskFiles = [...task.filesToModify, ...task.filesToRead];
        for (const file of taskFiles) {
          for (const pattern of agent.filePatterns) {
            if (this.matchPattern(file, pattern)) {
              score += 10;
              reasons.push(`File pattern match: ${pattern}`);
              break;
            }
          }
        }

        // Check file mappings (exact matches)
        for (const file of taskFiles) {
          if (agent.fileMappings.includes(file)) {
            score += 20;
            reasons.push(`Exact file mapping: ${file}`);
          }
        }

        // Check specializations (if task has labels or description)
        if (task.description) {
          const descLower = task.description.toLowerCase();
          for (const spec of agent.specializations) {
            if (descLower.includes(spec.toLowerCase())) {
              score += 5;
              reasons.push(`Specialization match: ${spec}`);
            }
          }
        }

        // Check labels
        for (const label of agent.labels) {
          if (task.title.toLowerCase().includes(label.toLowerCase()) ||
              task.description?.toLowerCase().includes(label.toLowerCase())) {
            score += 3;
            reasons.push(`Label match: ${label}`);
          }
        }

        // Prefer agents with fewer current tasks (if we track that)
        // For now, we'll use a base score

        if (score > 0) {
          matches.push({
            agent,
            score,
            reason: reasons.join('; '),
          });
        }
      }

      // Sort by score descending
      matches.sort((a, b) => b.score - a.score);

      if (matches.length === 0) {
        // Fallback to orchestrator or generic agent
        const fallback = agents.find((a) => a.type === 'orchestrator' || a.type === 'generic');
        return {
          agent: fallback || null,
          score: 1,
          reason: 'No specific match, using fallback agent',
        };
      }

      return {
        agent: matches[0].agent,
        score: matches[0].score,
        reason: matches[0].reason,
      };
    } finally {
      dbManager.close();
    }
  }

  /**
   * Simple pattern matching (glob-like)
   */
  private matchPattern(file: string, pattern: string): boolean {
    // Convert glob pattern to regex
    const regexPattern = pattern
      .replace(/\*\*/g, '.*')
      .replace(/\*/g, '[^/]*')
      .replace(/\?/g, '.');

    try {
      const regex = new RegExp(`^${regexPattern}$`);
      return regex.test(file);
    } catch {
      // If regex fails, do simple string matching
      return file.includes(pattern.replace(/\*\*/g, '').replace(/\*/g, ''));
    }
  }

  /**
   * Update agent
   */
  async updateAgent(
    workspacePath: string,
    agentId: string,
    updates: Partial<CreateAgentInput>
  ): Promise<Agent | null> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const agentRepo = new AgentRepository(dbManager);
      return agentRepo.update(agentId, updates);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Enable/disable agent
   */
  async setAgentEnabled(workspacePath: string, agentId: string, enabled: boolean): Promise<Agent | null> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const agentRepo = new AgentRepository(dbManager);
      return agentRepo.update(agentId, { enabled });
    } finally {
      dbManager.close();
    }
  }

  /**
   * Create a new agent
   */
  async createAgent(workspacePath: string, input: CreateAgentInput): Promise<Agent> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const agentRepo = new AgentRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository.js')).ProjectRepository(dbManager);

      // Find project using normalized path matching
      const project = await this.findProjectByWorkspacePath(projectRepo, workspacePath);
      
      if (!project) {
        throw new Error(`Project not found for workspace path: ${workspacePath}`);
      }

      // Check if agent type already exists for this project
      const existingAgent = agentRepo.getByProjectAndType(project.id, input.type);
      if (existingAgent) {
        throw new Error(`Agent with type "${input.type}" already exists for this project`);
      }

      // Set project ID
      const agentInput: CreateAgentInput = {
        ...input,
        projectId: project.id,
      };

      return agentRepo.create(agentInput);
    } finally {
      dbManager.close();
    }
  }
}

export const agentService = new AgentService();
