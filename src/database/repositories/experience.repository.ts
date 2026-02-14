import type * as BetterSqlite3 from 'better-sqlite3';
import { DatabaseManager } from '../db.js';

export type MemoryScopeType = 'global' | 'org' | 'project' | 'task' | 'agent_session';

export interface MemoryScopeRecord {
  id: string;
  scopeType: MemoryScopeType;
  scopeKey: string;
  projectId: string | null;
  orgKey: string | null;
  taskId: string | null;
  agentSessionId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateExperienceInput {
  id?: string;
  runId?: string;
  projectId?: string | null;
  taskId?: string | null;
  agentId?: string | null;
  memoryScopeId?: string | null;
  stage?: string;
  inputPayload: Record<string, unknown>;
  retrievedContext?: Record<string, unknown> | null;
  appliedRules?: unknown[] | null;
  appliedSkills?: unknown[] | null;
  toolCalls?: unknown[] | null;
  diffSummary?: string | null;
  verification?: Record<string, unknown> | null;
  humanFeedback?: Record<string, unknown> | null;
  cost?: Record<string, unknown> | null;
  durationMs?: number | null;
  confidence?: number | null;
  outcome?: string | null;
}

export interface RetrievalEventInput {
  id?: string;
  projectId?: string | null;
  taskId?: string | null;
  agentId?: string | null;
  queryText: string;
  scopeChain?: string[] | null;
  filters?: Record<string, unknown> | null;
  resultEntryIds?: string[] | null;
  policyBreakdown?: Record<string, unknown> | null;
  latencyMs?: number | null;
}

function toJson(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  return JSON.stringify(value);
}

export class ExperienceRepository {
  private db: BetterSqlite3.Database;

  constructor(dbManager: DatabaseManager) {
    this.db = dbManager.getDatabase();
  }

  upsertMemoryScope(input: {
    scopeType: MemoryScopeType;
    scopeKey: string;
    projectId?: string | null;
    orgKey?: string | null;
    taskId?: string | null;
    agentSessionId?: string | null;
    metadata?: Record<string, unknown> | null;
  }): MemoryScopeRecord {
    const existing = this.db.prepare(
      'SELECT * FROM memory_scopes WHERE scope_type = ? AND scope_key = ?'
    ).get(input.scopeType, input.scopeKey) as any;

    if (existing) {
      this.db.prepare(`
        UPDATE memory_scopes
        SET project_id = COALESCE(?, project_id),
            org_key = COALESCE(?, org_key),
            task_id = COALESCE(?, task_id),
            agent_session_id = COALESCE(?, agent_session_id),
            metadata = COALESCE(?, metadata),
            updated_at = datetime('now')
        WHERE id = ?
      `).run(
        input.projectId ?? null,
        input.orgKey ?? null,
        input.taskId ?? null,
        input.agentSessionId ?? null,
        toJson(input.metadata),
        existing.id
      );
      return this.getMemoryScopeById(existing.id)!;
    }

    const id = `ms-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    this.db.prepare(`
      INSERT INTO memory_scopes (
        id, scope_type, scope_key, project_id, org_key, task_id, agent_session_id, metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.scopeType,
      input.scopeKey,
      input.projectId ?? null,
      input.orgKey ?? null,
      input.taskId ?? null,
      input.agentSessionId ?? null,
      toJson(input.metadata)
    );

    return this.getMemoryScopeById(id)!;
  }

  getMemoryScopeById(id: string): MemoryScopeRecord | null {
    const row = this.db.prepare('SELECT * FROM memory_scopes WHERE id = ?').get(id) as any;
    if (!row) {
      return null;
    }
    return this.mapScope(row);
  }

  createExperience(input: CreateExperienceInput): string {
    const id = input.id || `exp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    this.db.prepare(`
      INSERT INTO experiences (
        id, run_id, project_id, task_id, agent_id, memory_scope_id, stage,
        input_payload, retrieved_context, applied_rules, applied_skills, tool_calls,
        diff_summary, verification, human_feedback, cost, duration_ms, confidence, outcome
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.runId ?? null,
      input.projectId ?? null,
      input.taskId ?? null,
      input.agentId ?? null,
      input.memoryScopeId ?? null,
      input.stage ?? null,
      JSON.stringify(input.inputPayload),
      toJson(input.retrievedContext),
      toJson(input.appliedRules),
      toJson(input.appliedSkills),
      toJson(input.toolCalls),
      input.diffSummary ?? null,
      toJson(input.verification),
      toJson(input.humanFeedback),
      toJson(input.cost),
      input.durationMs ?? null,
      input.confidence ?? null,
      input.outcome ?? null
    );
    return id;
  }

  addArtifact(experienceId: string, artifact: {
    type: string;
    ref?: string;
    metadata?: Record<string, unknown> | null;
  }): string {
    const id = `exa-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    this.db.prepare(`
      INSERT INTO experience_artifacts (id, experience_id, artifact_type, artifact_ref, metadata)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, experienceId, artifact.type, artifact.ref ?? null, toJson(artifact.metadata));
    return id;
  }

  createRetrievalEvent(input: RetrievalEventInput): string {
    const id = input.id || `ret-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    this.db.prepare(`
      INSERT INTO retrieval_events (
        id, project_id, task_id, agent_id, query_text, scope_chain, filters, result_entry_ids, policy_breakdown, latency_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.projectId ?? null,
      input.taskId ?? null,
      input.agentId ?? null,
      input.queryText,
      toJson(input.scopeChain),
      toJson(input.filters),
      toJson(input.resultEntryIds),
      toJson(input.policyBreakdown),
      input.latencyMs ?? null
    );
    return id;
  }

  getRecentExperiences(limit = 20): Array<Record<string, unknown>> {
    const rows = this.db.prepare(
      'SELECT * FROM experiences ORDER BY created_at DESC LIMIT ?'
    ).all(limit) as any[];

    return rows.map((row) => ({
      id: row.id,
      runId: row.run_id,
      projectId: row.project_id,
      taskId: row.task_id,
      agentId: row.agent_id,
      stage: row.stage,
      outcome: row.outcome,
      confidence: row.confidence,
      durationMs: row.duration_ms,
      createdAt: row.created_at,
    }));
  }

  private mapScope(row: any): MemoryScopeRecord {
    return {
      id: row.id,
      scopeType: row.scope_type as MemoryScopeType,
      scopeKey: row.scope_key,
      projectId: row.project_id,
      orgKey: row.org_key,
      taskId: row.task_id,
      agentSessionId: row.agent_session_id,
      metadata: row.metadata ? JSON.parse(row.metadata) : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
