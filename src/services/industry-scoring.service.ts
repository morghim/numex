/**
 * Industry-specific scoring weight profiles for brand validation.
 * Different industries prioritize different aspects of visual identity —
 * luxury brands care more about typography, tech brands about scalability,
 * healthcare about accessibility.
 */

export interface ScoringProfile {
  name: string;
  description: string;
  contrast: number;
  textSize: number;
  title: number;
  viewBox: number;
  xmlns: number;
  selfContained: number;
  noScripts: number;
  clearSpace: number;
  scalability: number;
  paletteCompliance: number;
  colorLimit: number;
  fontLimit: number;
  aspectRatio: number;
  fileSize: number;
}

const DEFAULT_WEIGHTS: Omit<ScoringProfile, 'name' | 'description'> = {
  contrast: 1,
  textSize: 1,
  title: 1,
  viewBox: 1,
  xmlns: 1,
  selfContained: 1,
  noScripts: 1,
  clearSpace: 1,
  scalability: 1,
  paletteCompliance: 1,
  colorLimit: 1,
  fontLimit: 1,
  aspectRatio: 1,
  fileSize: 1,
};

function profile(
  name: string,
  description: string,
  overrides: Partial<Omit<ScoringProfile, 'name' | 'description'>>,
): ScoringProfile {
  return { ...DEFAULT_WEIGHTS, name, description, ...overrides };
}

export const INDUSTRY_PROFILES: Record<string, ScoringProfile> = {
  default: profile('Default', 'Balanced weights for general-purpose brand validation', {}),

  technology: profile('Technology', 'High scalability, strong contrast, controlled color palette', {
    scalability: 3,
    contrast: 2,
    colorLimit: 2,
  }),

  fintech: profile('Fintech', 'Trust-first — high contrast, self-contained assets, generous clear space', {
    contrast: 3,
    selfContained: 2,
    clearSpace: 2,
  }),

  healthcare: profile('Healthcare', 'Accessibility-critical — maximum contrast and text size enforcement', {
    contrast: 3,
    textSize: 3,
    title: 2,
  }),

  luxury: profile('Luxury', 'Typographic freedom, generous whitespace, relaxed aspect ratio', {
    fontLimit: 0.5,
    clearSpace: 3,
    aspectRatio: 0.5,
  }),

  ecommerce: profile('E-Commerce', 'Scalable icons, controlled palette, strong contrast for storefronts', {
    scalability: 3,
    colorLimit: 2,
    contrast: 2,
  }),

  education: profile('Education', 'Readability-first — large text, strong contrast, accessible titles', {
    textSize: 3,
    contrast: 2,
    title: 2,
  }),

  creative: profile('Creative', 'Relaxed color and shape constraints, generous clear space', {
    colorLimit: 0.5,
    aspectRatio: 0.5,
    clearSpace: 2,
  }),

  enterprise: profile('Enterprise', 'Corporate standards — self-contained, controlled typography, strong contrast', {
    contrast: 2,
    selfContained: 3,
    fontLimit: 2,
  }),
};

const RULE_TO_WEIGHT_FIELD: Record<string, keyof Omit<ScoringProfile, 'name' | 'description'>> = {
  'contrast-minimum': 'contrast',
  'text-size': 'textSize',
  'title-element': 'title',
  'viewBox': 'viewBox',
  'xmlns': 'xmlns',
  'self-contained': 'selfContained',
  'no-scripts': 'noScripts',
  'clear-space': 'clearSpace',
  'scalability': 'scalability',
  'palette-compliance': 'paletteCompliance',
  'color-limit': 'colorLimit',
  'font-limit': 'fontLimit',
  'aspect-ratio': 'aspectRatio',
  'file-size': 'fileSize',
};

/**
 * Fuzzy-match an industry string to a profile key.
 * Handles case-insensitive and partial/substring matches.
 */
export function getIndustryProfile(industry: string): ScoringProfile {
  const key = industry.toLowerCase().trim();

  if (INDUSTRY_PROFILES[key]) return INDUSTRY_PROFILES[key];

  for (const id of Object.keys(INDUSTRY_PROFILES)) {
    if (id.includes(key) || key.includes(id)) return INDUSTRY_PROFILES[id];
  }

  return INDUSTRY_PROFILES['default'];
}

/**
 * Apply industry weights to a base validation report to produce a weighted score.
 * Higher-weighted failures subtract more points from the maximum.
 */
export function calculateWeightedScore(
  baseReport: {
    totalChecks: number;
    issues: { rule: string; severity: 'error' | 'warning' | 'info' }[];
  },
  industry: string,
): { score: number; maxScore: number; percentage: number; profile: string } {
  const scoringProfile = getIndustryProfile(industry);

  const severityMultiplier: Record<string, number> = {
    error: 1.0,
    warning: 0.5,
    info: 0.25,
  };

  const allWeightFields = Object.values(RULE_TO_WEIGHT_FIELD);
  const maxScore = allWeightFields.reduce(
    (sum, field) => sum + (scoringProfile[field] as number),
    0,
  );

  let penalty = 0;
  for (const issue of baseReport.issues) {
    const field = RULE_TO_WEIGHT_FIELD[issue.rule];
    const weight = field ? (scoringProfile[field] as number) : 1;
    penalty += weight * (severityMultiplier[issue.severity] ?? 0.25);
  }

  const score = Math.max(0, maxScore - penalty);
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 100;

  return { score, maxScore, percentage, profile: scoringProfile.name };
}

/**
 * List all available industry profiles with id, name, and description.
 */
export function listIndustryProfiles(): { id: string; name: string; description: string }[] {
  return Object.entries(INDUSTRY_PROFILES).map(([id, p]) => ({
    id,
    name: p.name,
    description: p.description,
  }));
}
