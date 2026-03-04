import { describe, it, expect } from 'vitest';
import {
  getIndustryProfile,
  calculateWeightedScore,
  listIndustryProfiles,
  INDUSTRY_PROFILES,
} from '../industry-scoring.service.js';

describe('getIndustryProfile', () => {
  it('returns correct profile for exact match', () => {
    const profile = getIndustryProfile('technology');
    expect(profile.name).toBe('Technology');
    expect(profile.scalability).toBe(3);
    expect(profile.contrast).toBe(2);
    expect(profile.colorLimit).toBe(2);
  });

  it('returns default profile for unknown industry', () => {
    const profile = getIndustryProfile('underwater-basket-weaving');
    expect(profile.name).toBe('Default');
    expect(profile.contrast).toBe(1);
    expect(profile.scalability).toBe(1);
  });

  it('handles case-insensitive matches', () => {
    const profile = getIndustryProfile('Healthcare');
    expect(profile.name).toBe('Healthcare');
    expect(profile.contrast).toBe(3);
    expect(profile.textSize).toBe(3);
  });

  it('handles partial matches (substring)', () => {
    const profile = getIndustryProfile('tech');
    expect(profile.name).toBe('Technology');

    const finProfile = getIndustryProfile('fin');
    expect(finProfile.name).toBe('Fintech');
  });

  it('handles leading/trailing whitespace', () => {
    const profile = getIndustryProfile('  luxury  ');
    expect(profile.name).toBe('Luxury');
  });
});

describe('calculateWeightedScore', () => {
  it('gives higher penalties for high-weight rules', () => {
    const report = {
      totalChecks: 14,
      issues: [{ rule: 'contrast-minimum', severity: 'error' as const }],
    };

    const healthcareResult = calculateWeightedScore(report, 'healthcare');
    const defaultResult = calculateWeightedScore(report, 'default');

    expect(healthcareResult.score).toBeLessThan(healthcareResult.maxScore);
    expect(defaultResult.score).toBeLessThan(defaultResult.maxScore);
    // Healthcare penalizes contrast at weight 3, default at weight 1
    expect(healthcareResult.maxScore - healthcareResult.score).toBeGreaterThan(
      defaultResult.maxScore - defaultResult.score,
    );
  });

  it('technology profile penalizes scalability issues more than luxury profile', () => {
    const report = {
      totalChecks: 14,
      issues: [{ rule: 'scalability', severity: 'info' as const }],
    };

    const techResult = calculateWeightedScore(report, 'technology');
    const luxuryResult = calculateWeightedScore(report, 'luxury');

    const techPenalty = techResult.maxScore - techResult.score;
    const luxuryPenalty = luxuryResult.maxScore - luxuryResult.score;
    // Tech: scalability weight 3, Luxury: scalability weight 1 (default)
    expect(techPenalty).toBeGreaterThan(luxuryPenalty);
  });

  it('healthcare profile penalizes contrast issues more than creative profile', () => {
    const report = {
      totalChecks: 14,
      issues: [{ rule: 'contrast-minimum', severity: 'error' as const }],
    };

    const healthResult = calculateWeightedScore(report, 'healthcare');
    const creativeResult = calculateWeightedScore(report, 'creative');

    const healthPenalty = healthResult.maxScore - healthResult.score;
    const creativePenalty = creativeResult.maxScore - creativeResult.score;
    // Healthcare: contrast weight 3, Creative: contrast weight 1 (default)
    expect(healthPenalty).toBeGreaterThan(creativePenalty);
  });

  it('returns 100% when there are no issues', () => {
    const report = { totalChecks: 14, issues: [] };
    const result = calculateWeightedScore(report, 'default');
    expect(result.percentage).toBe(100);
    expect(result.score).toBe(result.maxScore);
  });

  it('returns the profile name in the result', () => {
    const report = { totalChecks: 14, issues: [] };
    const result = calculateWeightedScore(report, 'fintech');
    expect(result.profile).toBe('Fintech');
  });

  it('applies severity multipliers — warnings penalize less than errors', () => {
    const errorReport = {
      totalChecks: 14,
      issues: [{ rule: 'contrast-minimum', severity: 'error' as const }],
    };
    const warningReport = {
      totalChecks: 14,
      issues: [{ rule: 'contrast-minimum', severity: 'warning' as const }],
    };

    const errorResult = calculateWeightedScore(errorReport, 'default');
    const warningResult = calculateWeightedScore(warningReport, 'default');

    expect(errorResult.score).toBeLessThan(warningResult.score);
  });
});

describe('listIndustryProfiles', () => {
  it('returns all profiles', () => {
    const profiles = listIndustryProfiles();
    const profileKeys = Object.keys(INDUSTRY_PROFILES);

    expect(profiles).toHaveLength(profileKeys.length);
    expect(profiles.length).toBeGreaterThanOrEqual(9);
  });

  it('each entry has id, name, and description', () => {
    const profiles = listIndustryProfiles();
    for (const p of profiles) {
      expect(typeof p.id).toBe('string');
      expect(typeof p.name).toBe('string');
      expect(typeof p.description).toBe('string');
      expect(p.id.length).toBeGreaterThan(0);
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(0);
    }
  });

  it('includes default profile', () => {
    const profiles = listIndustryProfiles();
    const def = profiles.find((p) => p.id === 'default');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Default');
  });
});
