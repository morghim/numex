import { logger } from '../../utils/logger.js';
import type { Task } from '../../database/repositories/task.repository.js';
import { decisionPolicyService } from '../../services/decision-policy.service.js';
import type { MatchSkillsToTaskOutput } from './skill.activities.js';

export interface EvaluateDecisionInput {
  workspacePath: string;
  task: Task;
  candidateAgentId: string | null;
  candidateAgentScore?: number;
  skillMatches?: MatchSkillsToTaskOutput['matchedSkills'];
}

export interface EvaluateDecisionOutput {
  decision: ReturnType<typeof decisionPolicyService.evaluate>;
  suggestions: {
    preExecution: string[];
    duringExecution: string[];
    postExecution: string[];
  };
}

function buildSuggestionBundle(task: Task, confidence: number, risk: number): EvaluateDecisionOutput['suggestions'] {
  const files = [...(task.filesToModify || []), ...(task.filesToRead || [])];
  const hotFiles = files.slice(0, 5);

  const preExecution = [
    hotFiles.length > 0
      ? `Inspect high-impact files first: ${hotFiles.join(', ')}.`
      : 'Map project impact before editing to reduce regressions.',
    risk > 0.7
      ? 'High-risk path detected: add rollback notes before changing behavior.'
      : 'Define quick verification checks before implementation.',
  ];

  const duringExecution = [
    'After each atomic edit, run the narrowest relevant test/build check.',
    confidence < 0.5
      ? 'Low confidence: prefer smaller commits and request critic/reviewer checkpoint before finalization.'
      : 'Confidence acceptable: continue autonomously with frequent self-verification.',
  ];

  const postExecution = [
    'Provide quality verdict with confidence and unresolved risk notes.',
    'List rules/skills used and whether each reduced failures or rework.',
  ];

  return { preExecution, duringExecution, postExecution };
}

export async function evaluateDecisionActivity(
  input: EvaluateDecisionInput
): Promise<EvaluateDecisionOutput> {
  const selectedSkillIds = (input.skillMatches || [])
    .slice(0, 5)
    .map((entry) => (entry.skill as { id?: string; name?: string } | null)?.id || (entry.skill as { id?: string; name?: string } | null)?.name)
    .filter((id): id is string => Boolean(id));

  const decision = decisionPolicyService.evaluate({
    task: input.task,
    candidateAgentId: input.candidateAgentId,
    candidateAgentScore: input.candidateAgentScore,
    matchedSkillIds: selectedSkillIds,
  });

  const suggestions = buildSuggestionBundle(
    input.task,
    decision.confidence,
    decision.scoreBreakdown.risk
  );

  logger.info('🧭 Decision evaluated', {
    taskId: input.task.id,
    selectedAgentId: decision.selectedAgentId,
    score: decision.score,
    confidence: decision.confidence,
    requiresEscalation: decision.requiresEscalation,
    routing: decision.routing,
    traceId: decision.traceId,
  });

  return { decision, suggestions };
}
