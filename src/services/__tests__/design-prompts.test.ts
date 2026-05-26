/**
 * Design Prompts tests: verify prompt templates produce structured output.
 */

import { describe, it, expect } from 'vitest';
import {
  buildLogoPrompt,
  buildRefinementPrompt,
  buildBrandKitPrompt,
  buildUIComponentPrompt,
  buildDesignCritiquePrompt,
  buildRationalePrompt,
  BRAND_ARCHETYPES,
} from '../design-prompts.js';
import type { WorkspaceContext } from '../design-context.service.js';

const MOCK_CONTEXT: WorkspaceContext = {
  projectName: 'NumEx',
  description: 'A developer tools platform',
  techStack: ['react', 'typescript', 'tailwindcss'],
  cssFramework: 'tailwind',
  framework: 'react',
  existingColors: ['#2563eb', '#f97316'],
  existingDesigns: [],
  industry: 'technology',
};

describe('buildLogoPrompt', () => {
  it('includes project name and style', () => {
    const prompt = buildLogoPrompt(MOCK_CONTEXT, { text: 'NumEx', style: 'minimalist' });
    expect(prompt).toContain('NumEx');
    expect(prompt).toContain('minimalist');
    expect(prompt).toContain('SVG Output Format');
    expect(prompt).toContain('Visual Identity Standards');
    expect(prompt).toContain('WCAG 2.1');
    expect(prompt).toContain('Clear Space');
    expect(prompt).toContain('Color Palette Rules');
    expect(prompt).toContain('Typography Rules');
    expect(prompt).toContain('Scalability');
  });

  it('includes color preferences when provided', () => {
    const prompt = buildLogoPrompt(MOCK_CONTEXT, { primary_color: '#ff0000' });
    expect(prompt).toContain('#ff0000');
  });

  it('mentions existing brand colors when no color provided', () => {
    const prompt = buildLogoPrompt(MOCK_CONTEXT, {});
    expect(prompt).toContain('#2563eb');
  });

  it('includes dimensions', () => {
    const prompt = buildLogoPrompt(MOCK_CONTEXT, { width: 512, height: 512 });
    expect(prompt).toContain('512x512');
  });
});

describe('buildRefinementPrompt', () => {
  it('includes existing SVG and feedback', () => {
    const prompt = buildRefinementPrompt(MOCK_CONTEXT, {
      existingSvg: '<svg><circle r="10"/></svg>',
      feedback: 'make it more modern',
    });
    expect(prompt).toContain('circle r="10"');
    expect(prompt).toContain('make it more modern');
    expect(prompt).toContain('Refinement');
  });

  it('includes visual identity standards', () => {
    const prompt = buildRefinementPrompt(MOCK_CONTEXT, {
      existingSvg: '<svg></svg>',
      feedback: 'change color',
    });
    expect(prompt).toContain('Visual Identity Standards');
    expect(prompt).toContain('WCAG 2.1');
    expect(prompt).toContain('Clear Space');
  });
});

describe('buildBrandKitPrompt', () => {
  it('includes industry and tone', () => {
    const prompt = buildBrandKitPrompt(MOCK_CONTEXT, {
      industry: 'fintech',
      tone: 'professional',
      audience: 'enterprise',
    });
    expect(prompt).toContain('fintech');
    expect(prompt).toContain('professional');
    expect(prompt).toContain('enterprise');
    expect(prompt).toContain('palette');
    expect(prompt).toContain('typography');
  });

  it('includes JSON structure example', () => {
    const prompt = buildBrandKitPrompt(MOCK_CONTEXT, {});
    expect(prompt).toContain('"primary"');
    expect(prompt).toContain('"fontFamily"');
    expect(prompt).toContain('"borderRadius"');
  });

  it('includes brand kit visual identity standards', () => {
    const prompt = buildBrandKitPrompt(MOCK_CONTEXT, {});
    expect(prompt).toContain('Visual Identity Standards');
    expect(prompt).toContain('WCAG 2.1');
    expect(prompt).toContain('Material Design 3');
    expect(prompt).toContain('8pt Grid');
    expect(prompt).toContain('Dark Mode Readiness');
    expect(prompt).toContain('Logo Usage Guidelines');
  });
});

describe('buildUIComponentPrompt', () => {
  it('includes component type and framework', () => {
    const prompt = buildUIComponentPrompt(MOCK_CONTEXT, {
      componentType: 'button',
      framework: 'react',
      cssFramework: 'tailwind',
    });
    expect(prompt).toContain('button');
    expect(prompt).toContain('React');
    expect(prompt).toContain('Tailwind');
  });

  it('auto-detects framework from context', () => {
    const prompt = buildUIComponentPrompt(MOCK_CONTEXT, { componentType: 'card' });
    expect(prompt).toContain('react');
    expect(prompt).toContain('tailwind');
  });
});

describe('buildDesignCritiquePrompt', () => {
  it('includes SVG and review criteria', () => {
    const prompt = buildDesignCritiquePrompt(MOCK_CONTEXT, '<svg><rect fill="#f00"/></svg>');
    expect(prompt).toContain('rect fill="#f00"');
    expect(prompt).toContain('WCAG 2.1 Contrast');
    expect(prompt).toContain('Color Palette');
    expect(prompt).toContain('Clear Space');
    expect(prompt).toContain('Scalability');
    expect(prompt).toContain('SVG Quality');
    expect(prompt).toContain('standardsCompliance');
    expect(prompt).toContain('overallScore');
  });
});

describe('Professional design methodology in prompts', () => {
  it('includes brand archetype when specified', () => {
    const prompt = buildLogoPrompt(MOCK_CONTEXT, { text: 'Test', archetype: 'hero' });
    expect(prompt).toContain('Brand Archetype');
    expect(prompt).toContain('hero');
    expect(prompt).toContain('Bold, courageous');
  });

  it('includes professional design methodology', () => {
    const prompt = buildLogoPrompt(MOCK_CONTEXT, { text: 'Test' });
    expect(prompt).toContain('Symbol Semantics');
    expect(prompt).toContain('Negative Space');
    expect(prompt).toContain('Construction Grid');
    expect(prompt).toContain('Optical Centering');
    expect(prompt).toContain('Simplicity Test');
  });

  it('includes competitive differentiation when competitors specified', () => {
    const prompt = buildLogoPrompt(MOCK_CONTEXT, {
      text: 'Test',
      competitors: ['Google', 'Apple'],
    });
    expect(prompt).toContain('Competitive Differentiation');
    expect(prompt).toContain('Google');
    expect(prompt).toContain('Apple');
    expect(prompt).toContain('distinctly different');
  });

  it('includes font pairing when specified', () => {
    const prompt = buildLogoPrompt(MOCK_CONTEXT, {
      text: 'Test',
      fontPairing: { heading: 'Inter', body: 'JetBrains Mono' },
    });
    expect(prompt).toContain('Typography Direction');
    expect(prompt).toContain('Inter');
    expect(prompt).toContain('JetBrains Mono');
  });

  it('omits optional sections when not specified', () => {
    const prompt = buildLogoPrompt(MOCK_CONTEXT, { text: 'Test' });
    expect(prompt).not.toContain('Brand Archetype');
    expect(prompt).not.toContain('Competitive Differentiation');
    expect(prompt).not.toContain('Typography Direction');
  });
});

describe('BRAND_ARCHETYPES', () => {
  it('has 12 archetypes', () => {
    expect(Object.keys(BRAND_ARCHETYPES).length).toBe(12);
  });

  it('each archetype has description and visualTraits', () => {
    for (const [key, val] of Object.entries(BRAND_ARCHETYPES)) {
      expect(val.description, `${key} missing description`).toBeTruthy();
      expect(val.visualTraits, `${key} missing visualTraits`).toBeTruthy();
    }
  });
});

describe('buildRationalePrompt', () => {
  it('includes SVG and produces JSON output format', () => {
    const prompt = buildRationalePrompt(MOCK_CONTEXT, '<svg>test</svg>', {
      archetype: 'creator',
      style: 'modern',
      industry: 'technology',
    });
    expect(prompt).toContain('Design Rationale');
    expect(prompt).toContain('creator');
    expect(prompt).toContain('concept');
    expect(prompt).toContain('symbolMeaning');
    expect(prompt).toContain('colorRationale');
    expect(prompt).toContain('json');
  });
});
