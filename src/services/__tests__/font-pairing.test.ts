import { describe, it, expect } from 'vitest';
import {
  FONT_PAIRINGS,
  recommendFontPairings,
  getFontPairing,
  listFontPairings,
  fontPairingToCSS,
} from '../font-pairing.service.js';

describe('FONT_PAIRINGS', () => {
  it('contains at least 12 curated pairings', () => {
    expect(FONT_PAIRINGS.length).toBeGreaterThanOrEqual(12);
  });

  it('each pairing has all required fields', () => {
    for (const p of FONT_PAIRINGS) {
      expect(p.id).toBeTruthy();
      expect(p.name).toBeTruthy();
      expect(p.heading.fontFamily).toBeTruthy();
      expect(p.heading.weights.length).toBeGreaterThan(0);
      expect(p.heading.googleFontsUrl).toContain('fonts.googleapis.com');
      expect(p.body.fontFamily).toBeTruthy();
      expect(p.body.weights.length).toBeGreaterThan(0);
      expect(p.body.googleFontsUrl).toContain('fonts.googleapis.com');
      expect(p.mood.length).toBeGreaterThan(0);
      expect(p.industries.length).toBeGreaterThan(0);
    }
  });

  it('all pairing ids are unique', () => {
    const ids = FONT_PAIRINGS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('recommendFontPairings', () => {
  it('returns exactly 3 results', () => {
    const results = recommendFontPairings('technology', 'modern');
    expect(results).toHaveLength(3);
  });

  it('returns tech pairings for technology + modern', () => {
    const results = recommendFontPairings('technology', 'modern');
    const ids = results.map((r) => r.id);
    expect(ids).toContain('inter-jetbrains-mono');
  });

  it('returns corporate pairings for finance + professional', () => {
    const results = recommendFontPairings('finance', 'professional');
    const ids = results.map((r) => r.id);
    expect(ids).toContain('ibm-plex-sans-serif');
  });

  it('returns creative pairings for design + artistic', () => {
    const results = recommendFontPairings('design', 'artistic');
    const ids = results.map((r) => r.id);
    expect(ids).toContain('playfair-lato');
  });

  it('returns friendly pairings for education + friendly', () => {
    const results = recommendFontPairings('education', 'friendly');
    const ids = results.map((r) => r.id);
    expect(ids).toContain('nunito-open-sans');
  });

  it('returns luxury pairings for luxury + premium', () => {
    const results = recommendFontPairings('luxury', 'premium');
    const ids = results.map((r) => r.id);
    expect(ids).toContain('bodoni-moda-outfit');
  });

  it('returns minimal pairings for saas + clean', () => {
    const results = recommendFontPairings('saas', 'clean');
    const ids = results.map((r) => r.id);
    expect(ids).toContain('poppins-inter');
  });

  it('handles case-insensitive and whitespace input', () => {
    const results = recommendFontPairings('  Technology  ', '  Modern  ');
    const ids = results.map((r) => r.id);
    expect(ids).toContain('inter-jetbrains-mono');
  });
});

describe('recommendation scoring', () => {
  it('prefers exact industry + mood match over partial', () => {
    const results = recommendFontPairings('technology', 'modern');
    const topId = results[0].id;
    expect(['inter-jetbrains-mono', 'space-grotesk-dm-mono', 'poppins-inter']).toContain(topId);
  });

  it('ranks industry-matched results above unmatched', () => {
    const results = recommendFontPairings('gaming', 'playful');
    expect(results[0].id).toBe('quicksand-rubik');
  });

  it('considers partial keyword overlap', () => {
    const results = recommendFontPairings('tech', 'modern');
    const topIds = results.map((r) => r.id);
    expect(
      topIds.some((id) => ['inter-jetbrains-mono', 'space-grotesk-dm-mono', 'poppins-inter'].includes(id)),
    ).toBe(true);
  });
});

describe('getFontPairing', () => {
  it('returns correct pairing by id', () => {
    const pairing = getFontPairing('inter-jetbrains-mono');
    expect(pairing).toBeDefined();
    expect(pairing!.heading.fontFamily).toBe('Inter');
    expect(pairing!.body.fontFamily).toBe('JetBrains Mono');
  });

  it('returns undefined for unknown id', () => {
    expect(getFontPairing('nonexistent-id')).toBeUndefined();
  });

  it('finds every pairing by its id', () => {
    for (const p of FONT_PAIRINGS) {
      expect(getFontPairing(p.id)).toBe(p);
    }
  });
});

describe('listFontPairings', () => {
  it('returns all pairings', () => {
    const list = listFontPairings();
    expect(list).toHaveLength(FONT_PAIRINGS.length);
  });

  it('returns a copy, not the original array', () => {
    const list = listFontPairings();
    expect(list).not.toBe(FONT_PAIRINGS);
    expect(list).toEqual(FONT_PAIRINGS);
  });
});

describe('fontPairingToCSS', () => {
  it('generates valid CSS with @import statements', () => {
    const pairing = getFontPairing('inter-jetbrains-mono')!;
    const css = fontPairingToCSS(pairing);
    expect(css).toContain("@import url('https://fonts.googleapis.com/css2?family=Inter");
    expect(css).toContain("@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono");
  });

  it('includes CSS custom properties', () => {
    const pairing = getFontPairing('playfair-lato')!;
    const css = fontPairingToCSS(pairing);
    expect(css).toContain("--font-heading: 'Playfair Display'");
    expect(css).toContain("--font-body: 'Lato'");
  });

  it('includes heading and body selectors', () => {
    const pairing = getFontPairing('poppins-inter')!;
    const css = fontPairingToCSS(pairing);
    expect(css).toContain('h1, h2, h3, h4, h5, h6');
    expect(css).toContain('font-family: var(--font-heading)');
    expect(css).toContain('body, p, li, td');
    expect(css).toContain('font-family: var(--font-body)');
  });

  it('produces valid CSS for every pairing', () => {
    for (const p of FONT_PAIRINGS) {
      const css = fontPairingToCSS(p);
      expect(css).toContain('@import');
      expect(css).toContain(':root');
      expect(css).toContain('--font-heading');
      expect(css).toContain('--font-body');
    }
  });
});
