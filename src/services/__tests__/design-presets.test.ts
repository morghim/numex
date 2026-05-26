import { describe, it, expect } from 'vitest';
import {
  listPresets,
  getPreset,
  findPresetsByIndustry,
  presetToCreateInput,
} from '../design-presets.js';

describe('listPresets', () => {
  it('returns 8 presets', () => {
    expect(listPresets()).toHaveLength(8);
  });
});

describe('getPreset', () => {
  it('returns correct preset by id saas-modern', () => {
    const preset = getPreset('saas-modern');
    expect(preset).toBeDefined();
    expect(preset!.name).toBe('Modern SaaS');
    expect(preset!.id).toBe('saas-modern');
  });

  it('returns undefined for non-existent id', () => {
    expect(getPreset('does-not-exist')).toBeUndefined();
  });
});

describe('findPresetsByIndustry', () => {
  it('finds fintech preset', () => {
    const results = findPresetsByIndustry('fintech');
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results[0].industry).toBe('fintech');
  });

  it('finds multiple technology presets', () => {
    const results = findPresetsByIndustry('technology');
    expect(results.length).toBeGreaterThanOrEqual(2);
    for (const preset of results) {
      expect(preset.industry.toLowerCase()).toContain('technology');
    }
  });

  it('returns empty for unknown industry', () => {
    expect(findPresetsByIndustry('aerospace')).toHaveLength(0);
  });
});

describe('presetToCreateInput', () => {
  it('converts preset to CreateDesignInput with use_ai true', () => {
    const preset = getPreset('saas-modern')!;
    const input = presetToCreateInput(preset);
    expect(input.use_ai).toBe(true);
    expect(input.style).toBe(preset.style);
    expect(input.industry).toBe(preset.industry);
    expect(input.primary_color).toBe(preset.colors.primary);
    expect(input.secondary_color).toBe(preset.colors.secondary);
  });

  it('includes text when provided', () => {
    const preset = getPreset('saas-modern')!;
    const input = presetToCreateInput(preset, 'Acme Corp');
    expect(input.text).toBe('Acme Corp');
  });
});

describe('preset validation', () => {
  it('all presets have required fields', () => {
    for (const preset of listPresets()) {
      expect(preset.id).toBeTruthy();
      expect(preset.name).toBeTruthy();
      expect(preset.industry).toBeTruthy();
      expect(preset.style).toBeTruthy();
      expect(preset.mood).toBeTruthy();
      expect(preset.complexity).toBeTruthy();
      expect(preset.colors).toBeDefined();
      expect(preset.colors.primary).toBeTruthy();
      expect(preset.colors.secondary).toBeTruthy();
    }
  });

  it('all preset colors are valid hex codes', () => {
    const hexPattern = /^#[0-9a-fA-F]{6}$/;
    for (const preset of listPresets()) {
      expect(preset.colors.primary).toMatch(hexPattern);
      expect(preset.colors.secondary).toMatch(hexPattern);
    }
  });
});
