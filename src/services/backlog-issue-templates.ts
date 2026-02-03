/**
 * Backlog issue templates — canonical module for template definitions and body building.
 *
 * Defines Bug and Feature issue templates (section keys + placeholders), parses AI
 * FINAL_SUMMARY output into sections, and builds GitHub issue body from template.
 * Used by backlog CLI (smart-add) and tests.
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

/**
 * Definition of an issue template: section keys and optional placeholder text per section.
 * Used for building issue bodies and for documentation.
 */
export interface IssueTemplateDefinition {
  /** Section headers in display order */
  sectionKeys: readonly string[];
  /** Optional placeholder or default text when section content is missing */
  placeholders?: Partial<Record<string, string>>;
}

/** Bug template: sections and default placeholders for bug reports */
export const BUG_TEMPLATE: IssueTemplateDefinition = {
  sectionKeys: BUG_TEMPLATE_SECTIONS,
  placeholders: {
    Description: 'Describe the bug and impact.',
    'Steps to Reproduce': '1. Step one\n2. Step two\n3. ...',
    'Expected behavior': 'What should happen.',
    'Actual behavior': 'What actually happens.',
    Environment: 'OS, browser/version, app version (or N/A).',
  },
};

/** Feature template: sections and default placeholders for feature requests */
export const FEATURE_TEMPLATE: IssueTemplateDefinition = {
  sectionKeys: FEATURE_TEMPLATE_SECTIONS,
  placeholders: {
    Description: 'Overview of the feature.',
    Summary: 'Brief summary.',
    'Acceptance criteria': '- Criterion 1\n- Criterion 2',
    'Suggested implementation': 'High-level approach or file areas.',
  },
};

/**
 * Canonical Bug and Feature templates by issue type.
 * task/docs use FEATURE_TEMPLATE.
 */
export const ISSUE_TEMPLATES: Record<IssueType, IssueTemplateDefinition> = {
  bug: BUG_TEMPLATE,
  feature: FEATURE_TEMPLATE,
  task: FEATURE_TEMPLATE,
  docs: FEATURE_TEMPLATE,
};

export type BugSectionKey = (typeof BUG_TEMPLATE_SECTIONS)[number];
export type FeatureSectionKey = (typeof FEATURE_TEMPLATE_SECTIONS)[number];

/** Parsed sections from AI (key = section heading, value = content) */
export type TemplateSections = Partial<Record<string, string>>;

/**
 * Get the full template definition (section keys + placeholders) for the given issue type
 */
export function getTemplateDefinition(type: IssueType): IssueTemplateDefinition {
  switch (type) {
    case 'bug':
      return BUG_TEMPLATE;
    case 'feature':
    case 'task':
    case 'docs':
    default:
      return FEATURE_TEMPLATE;
  }
}

/**
 * Get section keys for the given issue type
 */
export function getTemplateSectionKeys(type: IssueType): readonly string[] {
  return getTemplateDefinition(type).sectionKeys;
}

/**
 * Build issue body from template sections.
 * Uses provided sections when present; when usePlaceholdersForEmpty is true, fills missing
 * sections with the template placeholder (if any). If no sections are provided and not
 * using placeholders, returns fallbackDescription (single-block body).
 */
export function buildIssueBody(
  type: IssueType,
  sections: TemplateSections | null,
  fallbackDescription: string,
  options?: { usePlaceholdersForEmpty?: boolean }
): string {
  const usePlaceholders = options?.usePlaceholdersForEmpty ?? false;
  const def = getTemplateDefinition(type);
  const keys = def.sectionKeys;

  if (!sections || Object.keys(sections).length === 0) {
    if (!usePlaceholders || !def.placeholders) {
      return fallbackDescription;
    }
    // Build body from template placeholders only
    const parts = keys.map((key) => {
      const value = def.placeholders?.[key] ?? '';
      return value ? `## ${key}\n\n${value}` : '';
    }).filter(Boolean);
    return parts.length > 0 ? parts.join('\n\n') : fallbackDescription;
  }

  const parts: string[] = [];
  for (const key of keys) {
    const value = sections[key]?.trim();
    const content = value || (usePlaceholders ? def.placeholders?.[key] : undefined);
    if (content) {
      parts.push(`## ${key}\n\n${content}`);
    }
  }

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

const VALID_ISSUE_TYPES: readonly IssueType[] = ['bug', 'feature', 'task', 'docs'];

/**
 * Parse issue type from AI response. Looks for "Type: bug|feature|task|docs" (case-insensitive).
 * When AI omits Type or uses an invalid value, returns DEFAULT_ISSUE_TYPE (feature).
 */
export function parseTypeFromResponse(responseText: string): IssueType {
  const match = responseText.match(/Type:\s*(\w+)/i);
  if (!match) return DEFAULT_ISSUE_TYPE;
  const raw = match[1].toLowerCase();
  return VALID_ISSUE_TYPES.includes(raw as IssueType) ? (raw as IssueType) : DEFAULT_ISSUE_TYPE;
}

/**
 * Ensure the given type is a valid IssueType. When AI does not adhere to Type field,
 * use this before building body/labels so we always default to DEFAULT_ISSUE_TYPE (feature).
 */
export function ensureValidType(type: string | undefined | null): IssueType {
  if (type == null || typeof type !== 'string') return DEFAULT_ISSUE_TYPE;
  const raw = type.toLowerCase().trim();
  return VALID_ISSUE_TYPES.includes(raw as IssueType) ? (raw as IssueType) : DEFAULT_ISSUE_TYPE;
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
 * Returns empty object when input is missing/invalid (fallback-safe).
 */
export function parseSectionsFromResponse(
  finalSummaryBlock: string,
  type: IssueType
): TemplateSections {
  if (typeof finalSummaryBlock !== 'string' || !finalSummaryBlock.trim()) {
    return {};
  }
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
