import * as path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { logger } from '../utils/logger.js';
import { mapWorkspacePath } from '../utils/workspace-path.js';
import { ExperienceRepository, MemoryScopeType } from '../database/repositories/experience.repository.js';
import { ProjectRepository } from '../database/repositories/project.repository.js';

export interface ExperienceObject {
  runId?: string;
  stage?: string;
  input: Record<string, unknown>;
  retrievedContext?: Record<string, unknown>;
  appliedRules?: unknown[];
  appliedSkills?: unknown[];
  toolCalls?: unknown[];
  diff?: string;
  verification?: Record<string, unknown>;
  humanFeedback?: Record<string, unknown>;
  cost?: Record<string, unknown>;
  durationMs?: number;
  confidence?: number;
  outcome?: 'success' | 'failed' | 'partial' | 'escalated';
  taskId?: string;
  agentId?: string;
  sessionId?: string;
  scopeType?: MemoryScopeType;
}

export interface RetrievalTraceInput {
  queryText: string;
  taskId?: string;
  agentId?: string;
  filters?: Record<string, unknown>;
  resultEntryIds?: string[];
  policyBreakdown?: Record<string, unknown>;
  latencyMs?: number;
}

export class ExperienceService {
  private getDbManager(workspacePath: string) {
    const mapped = mapWorkspacePath(workspacePath);
    return createProjectDatabase(path.resolve(mapped));
  }

  async captureExperience(workspacePath: string, experience: ExperienceObject): Promise<string> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const projectRepo = new ProjectRepository(dbManager);
      const projects = projectRepo.getAll(true);
      const resolved = path.resolve(mapWorkspacePath(workspacePath));
      const project = projects.find((p) => path.resolve(p.workspacePath) === resolved) || null;
      const projectId = project?.id ?? null;
      const orgKey = project?.githubRepo?.split('/')[0] ?? null;

      const repo = new ExperienceRepository(dbManager);
      const scopeType: MemoryScopeType = experience.scopeType
        || (experience.sessionId ? 'agent_session' : experience.taskId ? 'task' : projectId ? 'project' : 'global');
      const scopeKey =
        scopeType === 'agent_session'
          ? (experience.sessionId || `session:${projectId || 'unknown'}`)
          : scopeType === 'task'
            ? (experience.taskId || `task:${projectId || 'unknown'}`)
            : scopeType === 'project'
              ? (projectId || 'project:unknown')
              : scopeType === 'org'
                ? (orgKey || 'org:unknown')
                : 'global';

      const scope = repo.upsertMemoryScope({
        scopeType,
        scopeKey,
        projectId,
        orgKey,
        taskId: experience.taskId ?? null,
        agentSessionId: experience.sessionId ?? null,
        metadata: { workspacePath: resolved },
      });

      const experienceId = repo.createExperience({
        runId: experience.runId,
        projectId,
        taskId: experience.taskId ?? null,
        agentId: experience.agentId ?? null,
        memoryScopeId: scope.id,
        stage: experience.stage,
        inputPayload: experience.input,
        retrievedContext: experience.retrievedContext ?? null,
        appliedRules: experience.appliedRules ?? null,
        appliedSkills: experience.appliedSkills ?? null,
        toolCalls: experience.toolCalls ?? null,
        diffSummary: experience.diff ?? null,
        verification: experience.verification ?? null,
        humanFeedback: experience.humanFeedback ?? null,
        cost: experience.cost ?? null,
        durationMs: experience.durationMs ?? null,
        confidence: experience.confidence ?? null,
        outcome: experience.outcome ?? null,
      });

      return experienceId;
    } finally {
      dbManager.close();
    }
  }

  async logRetrievalTrace(workspacePath: string, input: RetrievalTraceInput): Promise<string> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const projectRepo = new ProjectRepository(dbManager);
      const projects = projectRepo.getAll(true);
      const resolved = path.resolve(mapWorkspacePath(workspacePath));
      const project = projects.find((p) => path.resolve(p.workspacePath) === resolved) || null;
      const projectId = project?.id ?? null;
      const orgKey = project?.githubRepo?.split('/')[0];

      const scopeChain = [
        input.taskId ? `task:${input.taskId}` : null,
        projectId ? `project:${projectId}` : null,
        orgKey ? `org:${orgKey}` : null,
        'global',
      ].filter(Boolean) as string[];

      const repo = new ExperienceRepository(dbManager);
      return repo.createRetrievalEvent({
        projectId,
        taskId: input.taskId ?? null,
        agentId: input.agentId ?? null,
        queryText: input.queryText,
        scopeChain,
        filters: input.filters ?? null,
        resultEntryIds: input.resultEntryIds ?? null,
        policyBreakdown: input.policyBreakdown ?? null,
        latencyMs: input.latencyMs ?? null,
      });
    } finally {
      dbManager.close();
    }
  }

  async getRecentExperiences(workspacePath: string, limit = 20): Promise<Array<Record<string, unknown>>> {
    const dbManager = this.getDbManager(workspacePath);
    await dbManager.initialize();

    try {
      const repo = new ExperienceRepository(dbManager);
      return repo.getRecentExperiences(limit);
    } finally {
      dbManager.close();
    }
  }
}

export const experienceService = new ExperienceService();
