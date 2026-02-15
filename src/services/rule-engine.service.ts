import * as path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { learningLoopService, AutoRule } from './learning-loop.service.js';

const PRECEDENCE: Record<string, number> = {
  security: 300,
  correctness: 200,
  style: 100,
};

export interface ResolvedRuleSet {
  selected: AutoRule[];
  dropped: Array<{
    selectedRuleId: string;
    droppedRuleId: string;
    reason: string;
  }>;
}

function inferDomain(rule: AutoRule): 'security' | 'correctness' | 'style' {
  const domain = ((rule as any).conflictDomain || '').toLowerCase();
  if (domain === 'security' || domain === 'correctness' || domain === 'style') {
    return domain;
  }
  const sourceType = (rule.sourceType || '').toLowerCase();
  if (sourceType.includes('security')) {
    return 'security';
  }
  if (sourceType.includes('build') || sourceType.includes('error') || sourceType.includes('pr')) {
    return 'correctness';
  }
  return 'style';
}

function computeRulePriority(rule: AutoRule): number {
  const domain = inferDomain(rule);
  const base = PRECEDENCE[domain];
  const confidence = typeof (rule as any).confidence === 'number' ? (rule as any).confidence : 0.5;
  const explicitPriority = typeof (rule as any).priority === 'number' ? (rule as any).priority : 50;
  const occurrences = Number(rule.occurrenceCount || 0);
  return base + explicitPriority + confidence * 10 + Math.min(occurrences, 50);
}

export class RuleEngineService {
  async resolveRules(
    workspacePath: string,
    projectId: string,
    options?: { taskId?: string; filePaths?: string[] }
  ): Promise<ResolvedRuleSet> {
    const rules = await learningLoopService.getActiveAutoRules(workspacePath, projectId);
    const now = Date.now();

    const candidates = rules.filter((rule) => {
      const ttlHours = Number((rule as any).ttlHours || 0);
      if (ttlHours > 0) {
        const updatedAtMs = Date.parse(rule.updatedAt);
        if (Number.isFinite(updatedAtMs)) {
          const ageHours = (now - updatedAtMs) / (1000 * 60 * 60);
          if (ageHours > ttlHours) {
            return false;
          }
        }
      }

      if (!options?.filePaths?.length || !rule.fileGlob) {
        return true;
      }

      const simplePattern = rule.fileGlob.replace(/\*\*/g, '').replace(/\*/g, '');
      return options.filePaths.some((f) => f.includes(simplePattern));
    });

    const grouped = new Map<string, AutoRule[]>();
    for (const rule of candidates) {
      const key = inferDomain(rule);
      const list = grouped.get(key) || [];
      list.push(rule);
      grouped.set(key, list);
    }

    const selected: AutoRule[] = [];
    const dropped: Array<{ selectedRuleId: string; droppedRuleId: string; reason: string }> = [];

    for (const [, domainRules] of Array.from(grouped.entries())) {
      if (domainRules.length === 1) {
        selected.push(domainRules[0]);
        continue;
      }

      const ordered = [...domainRules].sort((a, b) => computeRulePriority(b) - computeRulePriority(a));
      const winner = ordered[0];
      selected.push(winner);
      for (let i = 1; i < ordered.length; i += 1) {
        dropped.push({
          selectedRuleId: winner.id,
          droppedRuleId: ordered[i].id,
          reason: `precedence:${inferDomain(winner)}`,
        });
      }
    }

    if (dropped.length > 0) {
      await this.recordConflictEvents(workspacePath, projectId, options?.taskId, dropped);
    }

    return { selected, dropped };
  }

  private async recordConflictEvents(
    workspacePath: string,
    projectId: string,
    taskId: string | undefined,
    dropped: Array<{ selectedRuleId: string; droppedRuleId: string; reason: string }>
  ): Promise<void> {
    const dbManager = createProjectDatabase(path.resolve(workspacePath));
    await dbManager.initialize();

    try {
      const db = dbManager.getDatabase();
      const stmt = db.prepare(`
        INSERT INTO rule_conflict_events (id, task_id, project_id, selected_rule_id, dropped_rule_id, reason)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const tx = db.transaction(() => {
        for (const item of dropped) {
          const id = `rce-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
          stmt.run(id, taskId || null, projectId, item.selectedRuleId, item.droppedRuleId, item.reason);
        }
      });
      tx();
    } finally {
      dbManager.close();
    }
  }
}

export const ruleEngineService = new RuleEngineService();
