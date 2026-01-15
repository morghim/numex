/**
 * Agent Service
 * Business logic for agent management and matching
 */

import { createProjectDatabase } from '../database/db';
import { AgentRepository, Agent, CreateAgentInput } from '../database/repositories/agent.repository';
import { TaskRepository, Task } from '../database/repositories/task.repository';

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
   * Get all agents for a project
   */
  async getAgents(workspacePath: string, enabledOnly = true): Promise<Agent[]> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const agentRepo = new AgentRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository')).ProjectRepository(dbManager);

      // Get project to find project ID
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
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
      const projectRepo = new (await import('../database/repositories/project.repository')).ProjectRepository(dbManager);

      // Get project to find project ID
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
      if (!project) {
        return null;
      }

      return agentRepo.getByProjectAndType(project.id, type);
    } finally {
      dbManager.close();
    }
  }

  /**
   * Match task to best agent
   */
  async matchAgentToTask(workspacePath: string, task: Task): Promise<AgentMatchResult> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const agentRepo = new AgentRepository(dbManager);
      const projectRepo = new (await import('../database/repositories/project.repository')).ProjectRepository(dbManager);

      // Get project to find project ID
      const projects = projectRepo.getAll();
      const project = projects.find((p) => p.workspacePath === workspacePath);
      if (!project) {
        return {
          agent: null,
          score: 0,
          reason: 'Project not found',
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
}

export const agentService = new AgentService();
