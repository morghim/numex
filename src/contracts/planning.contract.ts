import { z } from 'zod';

export const planningTodoPrioritySchema = z.enum([
  'critical',
  'high',
  'medium',
  'low',
]);

export const planningTodoSchema = z.object({
  title: z.string().min(3),
  description: z.string().optional(),
  priority: planningTodoPrioritySchema.default('medium'),
});

export const planningOutputSchema = z.object({
  summary: z.string().min(1).optional(),
  plan: z.string().min(1),
  risks: z.array(z.string()).default([]),
  testPlan: z.array(z.string()).default([]),
  rollback: z.array(z.string()).default([]),
  filesToInspect: z.array(z.string()).default([]),
  todos: z.array(planningTodoSchema).default([]),
});

export type PlanningOutputContract = z.infer<typeof planningOutputSchema>;

function extractJsonBlock(raw: string): string | null {
  const fenced = raw.match(/```json\s*([\s\S]*?)\s*```/i) || raw.match(/```\s*([\s\S]*?)\s*```/);
  if (fenced?.[1]) {
    return fenced[1];
  }

  const firstBrace = raw.indexOf('{');
  if (firstBrace < 0) {
    return null;
  }

  let depth = 0;
  for (let i = firstBrace; i < raw.length; i++) {
    if (raw[i] === '{') {
      depth += 1;
    } else if (raw[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return raw.slice(firstBrace, i + 1);
      }
    }
  }

  return null;
}

export function parsePlanningOutput(raw: string): PlanningOutputContract | null {
  const json = extractJsonBlock(raw);
  if (!json) {
    return null;
  }

  try {
    const parsed = JSON.parse(json);
    return planningOutputSchema.parse(parsed);
  } catch {
    return null;
  }
}

export function planningContractToMarkdown(contract: PlanningOutputContract): string {
  const lines: string[] = [];
  lines.push('## Plan');
  lines.push(contract.plan);
  lines.push('');

  if (contract.filesToInspect.length > 0) {
    lines.push('## Files to inspect');
    for (const file of contract.filesToInspect) {
      lines.push(`- ${file}`);
    }
    lines.push('');
  }

  lines.push('## Risks');
  if (contract.risks.length === 0) {
    lines.push('- None noted.');
  } else {
    for (const risk of contract.risks) {
      lines.push(`- ${risk}`);
    }
  }
  lines.push('');

  lines.push('## Test plan');
  if (contract.testPlan.length === 0) {
    lines.push('- Run relevant unit/integration tests.');
  } else {
    for (const test of contract.testPlan) {
      lines.push(`- ${test}`);
    }
  }
  lines.push('');

  lines.push('## Rollback');
  if (contract.rollback.length === 0) {
    lines.push('- Revert commit and restore previous behavior.');
  } else {
    for (const rollbackStep of contract.rollback) {
      lines.push(`- ${rollbackStep}`);
    }
  }
  lines.push('');

  lines.push('## Todos');
  if (contract.todos.length === 0) {
    lines.push('- [ ] **MEDIUM**: Validate scope and add execution todos');
  } else {
    for (const todo of contract.todos) {
      const description = todo.description ? ` (${todo.description})` : '';
      lines.push(`- [ ] **${todo.priority.toUpperCase()}**: ${todo.title}${description}`);
    }
  }

  return lines.join('\n');
}
