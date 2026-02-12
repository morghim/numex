import type { SubagentResult } from './subagent.service.js';

export interface CriticMergeInput {
  mainOutput: string;
  subagentResults: SubagentResult[];
  required?: boolean;
}

export interface CriticMergeOutput {
  mergedOutput: string;
  confidence: number;
  verdict: 'pass' | 'needs-review';
  conflicts: string[];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export class CriticMergeService {
  merge(input: CriticMergeInput): CriticMergeOutput {
    const conflicts: string[] = [];
    const successful = input.subagentResults.filter((result) => result.success);
    const failed = input.subagentResults.filter((result) => !result.success);

    if (input.required && successful.length === 0) {
      conflicts.push('critic-required-without-successful-subagent-evidence');
    }
    if (failed.length > 0) {
      conflicts.push(`subagent-failures:${failed.map((f) => f.subagentName).join(',')}`);
    }

    const qualitySignals = `${input.mainOutput} ${input.subagentResults.map((r) => r.output).join(' ')}`
      .toLowerCase();
    if (qualitySignals.includes('not sure') || qualitySignals.includes('uncertain')) {
      conflicts.push('low-certainty-language-detected');
    }
    if (qualitySignals.includes('todo') || qualitySignals.includes('follow up')) {
      conflicts.push('open-follow-ups-detected');
    }

    const confidence = clamp01(0.62 + successful.length * 0.08 - conflicts.length * 0.13);
    const verdict: CriticMergeOutput['verdict'] =
      conflicts.length > 0 || confidence < 0.55 ? 'needs-review' : 'pass';

    const criticSection = [
      '## Critic Merge',
      `- Verdict: ${verdict}`,
      `- Confidence: ${confidence.toFixed(2)}`,
      `- Successful subagents: ${successful.length}`,
      `- Failed subagents: ${failed.length}`,
      conflicts.length > 0
        ? `- Conflicts: ${conflicts.join('; ')}`
        : '- Conflicts: none',
      verdict === 'needs-review'
        ? '- Action: trigger reviewer/human checkpoint before finalization.'
        : '- Action: continue with normal finalization flow.',
    ].join('\n');

    return {
      mergedOutput: `${input.mainOutput}\n\n${criticSection}`,
      confidence,
      verdict,
      conflicts,
    };
  }
}

export const criticMergeService = new CriticMergeService();
