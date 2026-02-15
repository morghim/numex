/**
 * Agent Coordination Service
 * Manages inter-agent communication and collaboration.
 * Uses both in-memory cache and persistent knowledge base for durability.
 */

import { Agent } from '../database/repositories/agent.repository.js';
import { logger } from '../utils/logger.js';
import { Task } from '../database/repositories/task.repository.js';

export interface AgentCoordinationConfig {
  agents: Agent[];
  task: Task;
  communicationProtocol: 'shared-knowledge' | 'direct' | 'broadcast';
  workspacePath?: string;
}

export interface SharedKnowledge {
  agentId: string;
  content: string;
  contentType: 'decision' | 'finding' | 'code' | 'pattern';
  timestamp: Date;
}

export interface ConflictResolution {
  conflictType: 'overlapping-work' | 'contradictory-decisions' | 'resource-contention';
  agents: string[];
  resolution: string;
  resolved: boolean;
}

export class AgentCoordinationService {
  /** In-memory cache for fast access during a workflow run */
  private sharedKnowledge: Map<string, SharedKnowledge[]> = new Map();
  private conflicts: ConflictResolution[] = [];

  /**
   * Set up multi-agent collaboration
   */
  coordinateAgents(config: AgentCoordinationConfig): {
    coordinationPlan: string;
    agentAssignments: Map<string, string[]>;
  } {
    const { agents, task, communicationProtocol } = config;

    // Analyze task to determine coordination needs
    const coordinationPlan = this.buildCoordinationPlan(task, agents);
    const agentAssignments = this.assignWorkToAgents(task, agents);

    logger.info(`✅ Coordinated ${agents.length} agent(s) for task ${task.id}`);
    logger.info(`   Protocol: ${communicationProtocol}`);
    logger.info(`   Assignments: ${Array.from(agentAssignments.entries()).length}`);

    return {
      coordinationPlan,
      agentAssignments,
    };
  }

  /**
   * Share knowledge between agents.
   * Stores in-memory for fast access and persists to KB for durability.
   */
  shareKnowledge(
    fromAgentId: string,
    toAgentId: string | null, // null = broadcast
    knowledge: SharedKnowledge,
    workspacePath?: string
  ): void {
    const key = toAgentId || 'broadcast';
    if (!this.sharedKnowledge.has(key)) {
      this.sharedKnowledge.set(key, []);
    }
    this.sharedKnowledge.get(key)!.push(knowledge);

    // Persist to knowledge base (fire-and-forget, non-blocking)
    if (workspacePath) {
      this.persistKnowledgeToKB(fromAgentId, toAgentId, knowledge, workspacePath).catch((err) => {
        logger.warn(`⚠️ Failed to persist shared knowledge to KB: ${err.message}`);
      });
    }

    logger.info(`📤 Knowledge shared from ${fromAgentId} to ${toAgentId || 'all agents'}`);
  }

  /**
   * Persist shared knowledge to the knowledge base for cross-restart durability.
   */
  private async persistKnowledgeToKB(
    fromAgentId: string,
    toAgentId: string | null,
    knowledge: SharedKnowledge,
    workspacePath: string
  ): Promise<void> {
    try {
      const { knowledgeBaseService } = await import('./knowledge-base.service.js');
      await knowledgeBaseService.addEntry(workspacePath, {
        projectId: workspacePath,
        agentId: fromAgentId,
        contentType: knowledge.contentType === 'pattern' ? 'other' : knowledge.contentType as 'decision' | 'other',
        content: {
          type: 'agent-coordination',
          fromAgent: fromAgentId,
          toAgent: toAgentId || 'broadcast',
          knowledge: knowledge.content,
          timestamp: knowledge.timestamp.toISOString(),
        },
        metadata: {
          sharedWith: toAgentId ? [toAgentId] : ['broadcast'],
          coordinationType: knowledge.contentType,
        },
      });
    } catch (error: any) {
      logger.warn(`⚠️ KB persistence for coordination failed: ${error.message}`);
    }
  }

  /**
   * Get shared knowledge for an agent (from in-memory cache).
   * If cache is empty, attempt to load from KB.
   */
  getSharedKnowledge(agentId: string): SharedKnowledge[] {
    const broadcast = this.sharedKnowledge.get('broadcast') || [];
    const direct = this.sharedKnowledge.get(agentId) || [];
    return [...broadcast, ...direct];
  }

  /**
   * Load shared knowledge from the knowledge base for an agent.
   * Useful after a process restart when in-memory cache is empty.
   */
  async loadSharedKnowledgeFromKB(
    workspacePath: string,
    agentId: string
  ): Promise<SharedKnowledge[]> {
    try {
      const { knowledgeBaseService } = await import('./knowledge-base.service.js');
      const entries = await knowledgeBaseService.getSharedKnowledge(workspacePath, agentId);
      const loaded: SharedKnowledge[] = [];

      for (const entry of entries) {
        const content = entry.content as any;
        if (content?.type === 'agent-coordination') {
          loaded.push({
            agentId: content.fromAgent || entry.agentId,
            content: content.knowledge || '',
            contentType: content.coordinationType || 'finding',
            timestamp: new Date(content.timestamp || entry.createdAt),
          });
        }
      }

      // Merge into in-memory cache
      if (loaded.length > 0) {
        if (!this.sharedKnowledge.has(agentId)) {
          this.sharedKnowledge.set(agentId, []);
        }
        this.sharedKnowledge.get(agentId)!.push(...loaded);
        logger.info(`📥 Loaded ${loaded.length} shared knowledge entries from KB for agent ${agentId}`);
      }

      return loaded;
    } catch (error: any) {
      logger.warn(`⚠️ Failed to load shared knowledge from KB: ${error.message}`);
      return [];
    }
  }

  /**
   * Resolve conflicts between agents
   */
  resolveConflicts(conflicts: ConflictResolution[]): ConflictResolution[] {
    const resolved: ConflictResolution[] = [];

    for (const conflict of conflicts) {
      if (conflict.resolved) {
        resolved.push(conflict);
        continue;
      }

      // Auto-resolve based on conflict type
      let resolution: string;
      switch (conflict.conflictType) {
        case 'overlapping-work':
          resolution = this.resolveOverlappingWork(conflict);
          break;
        case 'contradictory-decisions':
          resolution = this.resolveContradictoryDecisions(conflict);
          break;
        case 'resource-contention':
          resolution = this.resolveResourceContention(conflict);
          break;
        default:
          resolution = 'Manual resolution required';
      }

      resolved.push({
        ...conflict,
        resolution,
        resolved: true,
      });
    }

    this.conflicts = resolved;
    return resolved;
  }

  /**
   * Merge results from multiple agents
   */
  mergeResults(agentResults: Map<string, string>): string {
    const sections: string[] = [];

    sections.push('# Combined Agent Results\n');

    for (const [agentId, result] of Array.from(agentResults.entries())) {
      sections.push(`## Agent: ${agentId}`);
      sections.push(result);
      sections.push('');
    }

    // Add conflict resolutions if any
    const unresolvedConflicts = this.conflicts.filter((c) => !c.resolved);
    if (unresolvedConflicts.length > 0) {
      sections.push('## Conflict Resolutions');
      for (const conflict of unresolvedConflicts) {
        sections.push(`- ${conflict.conflictType}: ${conflict.resolution}`);
      }
    }

    return sections.join('\n');
  }

  /**
   * Build coordination plan
   */
  private buildCoordinationPlan(task: Task, agents: Agent[]): string {
    const plan: string[] = [];

    plan.push(`# Coordination Plan for Task: ${task.title}`);
    plan.push('');
    plan.push(`**Agents:** ${agents.map((a) => a.name).join(', ')}`);
    plan.push(`**Task Complexity:** ${this.assessComplexity(task)}`);
    plan.push('');

    // Determine coordination strategy
    if (task.filesToModify && task.filesToModify.length > 3) {
      plan.push('## Strategy: Parallel Execution');
      plan.push('- Agents work on different files/modules in parallel');
      plan.push('- Share findings via knowledge base');
      plan.push('- Merge results at completion');
    } else if (task.dependencies && task.dependencies.length > 0) {
      plan.push('## Strategy: Sequential with Dependencies');
      plan.push('- Agents work in dependency order');
      plan.push('- Each agent shares output with next');
      plan.push('- Final agent merges all results');
    } else {
      plan.push('## Strategy: Collaborative');
      plan.push('- Agents collaborate on shared components');
      plan.push('- Real-time knowledge sharing');
      plan.push('- Conflict resolution as needed');
    }

    return plan.join('\n');
  }

  /**
   * Assign work to agents
   */
  private assignWorkToAgents(task: Task, agents: Agent[]): Map<string, string[]> {
    const assignments = new Map<string, string[]>();

    // Simple assignment: distribute files evenly
    const files = task.filesToModify || [];
    const filesPerAgent = Math.ceil(files.length / agents.length);

    for (let i = 0; i < agents.length; i++) {
      const start = i * filesPerAgent;
      const end = Math.min(start + filesPerAgent, files.length);
      const agentFiles = files.slice(start, end);
      assignments.set(agents[i].id, agentFiles);
    }

    return assignments;
  }

  /**
   * Assess task complexity
   */
  private assessComplexity(task: Task): string {
    const fileCount = (task.filesToModify?.length || 0) + (task.filesToRead?.length || 0);
    const depCount = (task.dependencies?.length || 0) + (task.blockers?.length || 0);
    const descLength = task.description?.length || 0;

    if (fileCount > 5 || depCount > 2 || descLength > 1000) {
      return 'High';
    } else if (fileCount > 2 || depCount > 0 || descLength > 500) {
      return 'Medium';
    }
    return 'Low';
  }

  /**
   * Resolve overlapping work conflicts
   */
  private resolveOverlappingWork(conflict: ConflictResolution): string {
    return `Split work: Each agent handles distinct parts. Use file-level locking to prevent conflicts.`;
  }

  /**
   * Resolve contradictory decisions
   */
  private resolveContradictoryDecisions(conflict: ConflictResolution): string {
    return `Use consensus: Agents discuss and agree on approach. Default to most experienced agent's decision.`;
  }

  /**
   * Resolve resource contention
   */
  private resolveResourceContention(conflict: ConflictResolution): string {
    return `Queue access: Agents take turns accessing shared resources. Use temporal ordering.`;
  }
}

export const agentCoordinationService = new AgentCoordinationService();
