import { z } from 'zod';

const severitySchema = z.enum(['low', 'medium', 'high', 'critical']);

export const reviewIssueSchema = z.object({
  file: z.string().min(1),
  line: z.number().int().positive(),
  description: z.string().min(1),
  severity: severitySchema.default('medium'),
});

export const reviewInlineCommentSchema = z.object({
  path: z.string().min(1),
  line: z.number().int().positive(),
  body: z.string().min(1),
  side: z.enum(['RIGHT', 'LEFT']).default('RIGHT'),
  beforeCode: z.string().optional(),
  afterCode: z.string().optional(),
  contextBefore: z.array(z.string()).optional(),
  contextAfter: z.array(z.string()).optional(),
});

export const reviewOutputSchema = z.object({
  summary: z.string().min(1),
  recommendation: z.enum(['APPROVE', 'REQUEST_CHANGES', 'COMMENT']),
  businessLogic: z.array(reviewIssueSchema).default([]),
  codeQuality: z.array(reviewIssueSchema).default([]),
  security: z.array(reviewIssueSchema).default([]),
  technical: z.array(reviewIssueSchema).default([]),
  reviewBody: z.string().min(1),
  inlineComments: z.array(reviewInlineCommentSchema).default([]),
});

export type ReviewOutputContract = z.infer<typeof reviewOutputSchema>;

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

export function parseReviewOutput(raw: string): ReviewOutputContract | null {
  const json = extractJsonBlock(raw);
  if (!json) {
    return null;
  }

  try {
    const parsed = JSON.parse(json);
    return reviewOutputSchema.parse(parsed);
  } catch {
    return null;
  }
}
