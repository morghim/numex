/**
 * Backlog issue templates
 * Bug/feature classification and template-based issue body building
 */

export type IssueType = 'bug' | 'feature' | 'task' | 'docs';

/** Default type when AI does not specify one */
export const DEFAULT_ISSUE_TYPE: IssueType = 'feature';

/** Map issue type to GitHub label (used when creating issue) */
export const TYPE_TO_LABEL: Record<IssueType, string> = {
  bug: 'bug',
  feature: 'enhancement',
  task: 'task',
  docs: 'documentation',
};

/** Bug template section keys (order preserved in body) */
export const BUG_TEMPLATE_SECTIONS = [
  'Description',
  'Steps to Reproduce',
  'Expected behavior',
  'Actual behavior',
  'Environment',
] as const;

/** Feature template section keys (order preserved in body) */
export const FEATURE_TEMPLATE_SECTIONS = [
  'Description',
  'Summary',
  'Acceptance criteria',
  'Suggested implementation',
] as const;

export type BugSectionKey = (typeof BUG_TEMPLATE_SECTIONS)[number];
export type FeatureSectionKey = (typeof FEATURE_TEMPLATE_SECTIONS)[number];

/** Parsed sections from AI (key = section heading, value = content) */
export type TemplateSections = Partial<Record<string, string>>;

/**
 * Get section keys for the given issue type
 */
export function getTemplateSectionKeys(type: IssueType): readonly string[] {
  switch (type) {
    case 'bug':
      return BUG_TEMPLATE_SECTIONS;
    case 'feature':
    case 'task':
    case 'docs':
    default:
      return FEATURE_TEMPLATE_SECTIONS;
  }
}

/**
 * Build issue body from template sections.
 * Uses provided sections when present; otherwise leaves section header with empty content.
 * If no sections are provided, returns fallbackDescription (single-block body).
 */
export function buildIssueBody(
  type: IssueType,
  sections: TemplateSections | null,
  fallbackDescription: string
): string {
  if (!sections || Object.keys(sections).length === 0) {
    return fallbackDescription;
  }

  const keys = getTemplateSectionKeys(type);
  const parts: string[] = [];

  for (const key of keys) {
    const value = sections[key]?.trim();
    if (value) {
      parts.push(`## ${key}\n\n${value}`);
    }
  }

  // If we have at least one section, use it; otherwise fallback
  if (parts.length === 0) {
    return fallbackDescription;
  }

  return parts.join('\n\n');
}

/**
 * Get the GitHub label for the given issue type (for applying to created issue)
 */
export function getLabelForType(type: IssueType): string {
  return TYPE_TO_LABEL[type];
}

/**
 * Merge type-derived label with suggested labels (no duplicates, type label first)
 */
export function mergeLabels(type: IssueType, suggestedLabels: string[] | undefined): string[] {
  const typeLabel = getLabelForType(type);
  const normalized = typeLabel.toLowerCase();
  const suggested = (suggestedLabels ?? []).map((l) => l.trim()).filter(Boolean);
  const seen = new Set<string>([normalized]);
  const result = [typeLabel];

  for (const label of suggested) {
    const lower = label.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(label);
    }
  }

  return result;
}

/**
 * Parse issue type from AI response. Looks for "Type: bug|feature|task|docs" (case-insensitive).
 * Default: feature.
 */
export function parseTypeFromResponse(responseText: string): IssueType {
  const match = responseText.match(/Type:\s*(bug|feature|task|docs)/i);
  if (!match) return DEFAULT_ISSUE_TYPE;
  return match[1].toLowerCase() as IssueType;
}

/** All possible section/header names that can appear in FINAL_SUMMARY (for regex terminators) */
const ALL_HEADERS = [
  'Title',
  'Description',
  'Steps to Reproduce',
  'Expected behavior',
  'Actual behavior',
  'Environment',
  'Summary',
  'Acceptance criteria',
  'Suggested implementation',
  'Suggested Files/Locations',
  'Labels',
  'Notes',
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extract template sections from AI response text (typically the block after FINAL_SUMMARY:).
 * Looks for "SectionName:" followed by content until the next known header.
 * Returns key-value map; keys are section names (as in template).
 */
export function parseSectionsFromResponse(
  finalSummaryBlock: string,
  type: IssueType
): TemplateSections {
  const keys = getTemplateSectionKeys(type);
  const sections: TemplateSections = {};

  for (const key of keys) {
    const escapedKey = escapeRegex(key);
    const others = ALL_HEADERS.filter((h) => h !== key).map(escapeRegex);
    const pattern = new RegExp(
      `(?:^|\\n)${escapedKey}:\\s*([\\s\\S]*?)(?=\\n(?:${others.join('|')}):|\\n##|$)`,
      'i'
    );
    const m = finalSummaryBlock.match(pattern);
    const content = m?.[1]?.trim();
    if (content) {
      sections[key] = content;
    }
  }

  return sections;
}
