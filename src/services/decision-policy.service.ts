import type { Task } from '../database/repositories/task.repository.js';
import { validateDecisionOutput, type DecisionOutputContract } from '../contracts/decision.contract.js';
import { modelRoutingService } from './model-routing.service.js';

export interface DecisionPolicyInput {
  task: Task;
  candidateAgentId: string | null;
  candidateAgentScore?: number;
  matchedSkillIds?: string[];
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function normalizeAgentScore(raw: number | undefined): number {
  if (!Number.isFinite(raw as number)) return 0;
  const score = Number(raw);
  // Existing matcher returns values that can be >1, normalize into [0, 1].
  return clamp01(score <= 1 ? score : score / 40);
}

function computeImpact(task: Task): number {
  const priority = (task.priority || '').toLowerCase();
  const priorityImpact =
    priority === 'critical'
      ? 1
      : priority === 'high'
      ? 0.85
      : priority === 'medium'
      ? 0.65
      : priority === 'low'
      ? 0.45
      : 0.5;
  const fileImpact = clamp01(((task.filesToModify?.length || 0) + (task.filesToRead?.length || 0)) / 8);
  return clamp01(priorityImpact * 0.7 + fileImpact * 0.3);
}

function computeRisk(task: Task): number {
  const filesTouched = (task.filesToModify?.length || 0) + (task.filesToRead?.length || 0);
  const dependencyCount = (task.dependencies?.length || 0) + (task.blockers?.length || 0);
  const signal = `${task.title} ${task.description || ''}`.toLowerCase();
  const riskyKeywords = [
    'security',
    'auth',
    'payment',
    'migration',
    'database',
    'schema',
    'temporal',
    'worker',
    'deploy',
    'production',
  ];
  const keywordHits = riskyKeywords.filter((kw) => signal.includes(kw)).length;

  return clamp01(filesTouched * 0.05 + dependencyCount * 0.08 + keywordHits * 0.1);
}

function computeCost(task: Task): number {
  const filesTouched = (task.filesToModify?.length || 0) + (task.filesToRead?.length || 0);
  const descriptionWeight = clamp01((task.description?.length || 0) / 1800);
  return clamp01(filesTouched * 0.06 + descriptionWeight * 0.4);
}

function computeDeadlineUrgency(task: Task): number {
  const priority = (task.priority || '').toLowerCase();
  if (priority === 'critical') return 1;
  if (priority === 'high') return 0.8;
  if (priority === 'medium') return 0.55;
  if (priority === 'low') return 0.35;
  return 0.45;
}

export class DecisionPolicyService {
  evaluate(input: DecisionPolicyInput): DecisionOutputContract {
    const impact = computeImpact(input.task);
    const risk = computeRisk(input.task);
    const cost = computeCost(input.task);
    const deadline = computeDeadlineUrgency(input.task);

    const normalizedAgentScore = normalizeAgentScore(input.candidateAgentScore);
    const skillCoverage = clamp01((input.matchedSkillIds?.length || 0) / 3);
    const confidence = clamp01(
      normalizedAgentScore * 0.45 + skillCoverage * 0.35 + (1 - risk) * 0.2
    );

    const score = clamp01(
      impact * 0.28 +
        confidence * 0.3 +
        (1 - risk) * 0.18 +
        (1 - cost) * 0.14 +
        deadline * 0.1
    );

    const requiresEscalation = !input.candidateAgentId || confidence < 0.45 || risk > 0.78;
    let escalationReason: string | undefined;
    if (!input.candidateAgentId) {
      escalationReason = 'no-agent-selected';
    } else if (risk > 0.78) {
      escalationReason = 'high-risk';
    } else if (confidence < 0.45) {
      escalationReason = 'low-confidence';
    }

    const routing = modelRoutingService.routeAllStages({
      risk,
      costSensitivity: cost,
    });

    return validateDecisionOutput({
      selectedAgentId: input.candidateAgentId,
      selectedSkillIds: (input.matchedSkillIds || []).slice(0, 5),
      score,
      scoreBreakdown: {
        impact,
        risk,
        confidence,
        cost,
        deadline,
      },
      confidence,
      requiresEscalation,
      escalationReason,
      routing: routing.map((entry) => ({ stage: entry.stage, model: entry.model })),
      traceId: `decision-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    });
  }
}

export const decisionPolicyService = new DecisionPolicyService();
