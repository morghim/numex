/**
 * Font Pairing Service: curated Google Font pairing recommendations
 * based on industry and mood. Deterministic lookup engine — no external API calls.
 */

export interface FontPairing {
  id: string;
  name: string;
  heading: {
    fontFamily: string;
    weights: number[];
    googleFontsUrl: string;
  };
  body: {
    fontFamily: string;
    weights: number[];
    googleFontsUrl: string;
  };
  mood: string[];
  industries: string[];
}

function gfUrl(family: string, weights: number[]): string {
  const encoded = family.replace(/ /g, '+');
  return `https://fonts.googleapis.com/css2?family=${encoded}:wght@${weights.join(';')}&display=swap`;
}

export const FONT_PAIRINGS: FontPairing[] = [
  // Tech/Modern
  {
    id: 'inter-jetbrains-mono',
    name: 'Inter + JetBrains Mono',
    heading: { fontFamily: 'Inter', weights: [500, 600, 700], googleFontsUrl: gfUrl('Inter', [500, 600, 700]) },
    body: { fontFamily: 'JetBrains Mono', weights: [400, 500], googleFontsUrl: gfUrl('JetBrains Mono', [400, 500]) },
    mood: ['modern', 'technical', 'clean', 'developer'],
    industries: ['technology', 'saas', 'developer-tools', 'startup'],
  },
  {
    id: 'space-grotesk-dm-mono',
    name: 'Space Grotesk + DM Mono',
    heading: { fontFamily: 'Space Grotesk', weights: [500, 600, 700], googleFontsUrl: gfUrl('Space Grotesk', [500, 600, 700]) },
    body: { fontFamily: 'DM Mono', weights: [400, 500], googleFontsUrl: gfUrl('DM Mono', [400, 500]) },
    mood: ['modern', 'futuristic', 'bold', 'technical'],
    industries: ['technology', 'crypto', 'ai', 'startup'],
  },

  // Corporate/Trust
  {
    id: 'ibm-plex-sans-serif',
    name: 'IBM Plex Sans + IBM Plex Serif',
    heading: { fontFamily: 'IBM Plex Sans', weights: [500, 600, 700], googleFontsUrl: gfUrl('IBM Plex Sans', [500, 600, 700]) },
    body: { fontFamily: 'IBM Plex Serif', weights: [400, 500], googleFontsUrl: gfUrl('IBM Plex Serif', [400, 500]) },
    mood: ['professional', 'trustworthy', 'corporate', 'reliable'],
    industries: ['enterprise', 'finance', 'consulting', 'government'],
  },
  {
    id: 'source-sans-serif',
    name: 'Source Sans 3 + Source Serif 4',
    heading: { fontFamily: 'Source Sans 3', weights: [500, 600, 700], googleFontsUrl: gfUrl('Source Sans 3', [500, 600, 700]) },
    body: { fontFamily: 'Source Serif 4', weights: [400, 500], googleFontsUrl: gfUrl('Source Serif 4', [400, 500]) },
    mood: ['professional', 'clean', 'trustworthy', 'editorial'],
    industries: ['publishing', 'finance', 'legal', 'enterprise'],
  },

  // Creative/Artistic
  {
    id: 'playfair-lato',
    name: 'Playfair Display + Lato',
    heading: { fontFamily: 'Playfair Display', weights: [500, 600, 700], googleFontsUrl: gfUrl('Playfair Display', [500, 600, 700]) },
    body: { fontFamily: 'Lato', weights: [300, 400, 700], googleFontsUrl: gfUrl('Lato', [300, 400, 700]) },
    mood: ['elegant', 'artistic', 'creative', 'sophisticated'],
    industries: ['design', 'fashion', 'art', 'media'],
  },
  {
    id: 'cormorant-montserrat',
    name: 'Cormorant Garamond + Montserrat',
    heading: { fontFamily: 'Cormorant Garamond', weights: [500, 600, 700], googleFontsUrl: gfUrl('Cormorant Garamond', [500, 600, 700]) },
    body: { fontFamily: 'Montserrat', weights: [400, 500, 600], googleFontsUrl: gfUrl('Montserrat', [400, 500, 600]) },
    mood: ['creative', 'refined', 'artistic', 'expressive'],
    industries: ['art', 'photography', 'editorial', 'culture'],
  },

  // Friendly/Casual
  {
    id: 'nunito-open-sans',
    name: 'Nunito + Open Sans',
    heading: { fontFamily: 'Nunito', weights: [600, 700, 800], googleFontsUrl: gfUrl('Nunito', [600, 700, 800]) },
    body: { fontFamily: 'Open Sans', weights: [400, 500, 600], googleFontsUrl: gfUrl('Open Sans', [400, 500, 600]) },
    mood: ['friendly', 'approachable', 'warm', 'casual'],
    industries: ['education', 'healthcare', 'non-profit', 'community'],
  },
  {
    id: 'quicksand-rubik',
    name: 'Quicksand + Rubik',
    heading: { fontFamily: 'Quicksand', weights: [500, 600, 700], googleFontsUrl: gfUrl('Quicksand', [500, 600, 700]) },
    body: { fontFamily: 'Rubik', weights: [400, 500], googleFontsUrl: gfUrl('Rubik', [400, 500]) },
    mood: ['playful', 'casual', 'friendly', 'fun'],
    industries: ['gaming', 'social', 'kids', 'lifestyle'],
  },

  // Luxury/Premium
  {
    id: 'bodoni-moda-outfit',
    name: 'Bodoni Moda + Outfit',
    heading: { fontFamily: 'Bodoni Moda', weights: [500, 600, 700], googleFontsUrl: gfUrl('Bodoni Moda', [500, 600, 700]) },
    body: { fontFamily: 'Outfit', weights: [300, 400, 500], googleFontsUrl: gfUrl('Outfit', [300, 400, 500]) },
    mood: ['luxury', 'premium', 'sophisticated', 'exclusive'],
    industries: ['luxury', 'jewelry', 'fashion', 'hospitality'],
  },
  {
    id: 'libre-baskerville-raleway',
    name: 'Libre Baskerville + Raleway',
    heading: { fontFamily: 'Libre Baskerville', weights: [400, 700], googleFontsUrl: gfUrl('Libre Baskerville', [400, 700]) },
    body: { fontFamily: 'Raleway', weights: [300, 400, 500, 600], googleFontsUrl: gfUrl('Raleway', [300, 400, 500, 600]) },
    mood: ['premium', 'classic', 'refined', 'timeless'],
    industries: ['real-estate', 'wine', 'luxury', 'architecture'],
  },

  // Minimal/Clean
  {
    id: 'poppins-inter',
    name: 'Poppins + Inter',
    heading: { fontFamily: 'Poppins', weights: [500, 600, 700], googleFontsUrl: gfUrl('Poppins', [500, 600, 700]) },
    body: { fontFamily: 'Inter', weights: [400, 500], googleFontsUrl: gfUrl('Inter', [400, 500]) },
    mood: ['minimal', 'clean', 'modern', 'neutral'],
    industries: ['saas', 'fintech', 'productivity', 'technology'],
  },
  {
    id: 'work-sans-merriweather',
    name: 'Work Sans + Merriweather',
    heading: { fontFamily: 'Work Sans', weights: [500, 600, 700], googleFontsUrl: gfUrl('Work Sans', [500, 600, 700]) },
    body: { fontFamily: 'Merriweather', weights: [300, 400, 700], googleFontsUrl: gfUrl('Merriweather', [300, 400, 700]) },
    mood: ['clean', 'readable', 'balanced', 'minimal'],
    industries: ['blog', 'publishing', 'education', 'media'],
  },
];

function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
}

function scorePairing(pairing: FontPairing, industry: string, mood: string): number {
  const normIndustry = normalize(industry);
  const normMood = normalize(mood);
  let score = 0;

  for (const ind of pairing.industries) {
    const normInd = normalize(ind);
    if (normInd === normIndustry) {
      score += 10;
    } else if (normInd.includes(normIndustry) || normIndustry.includes(normInd)) {
      score += 5;
    }
  }

  for (const m of pairing.mood) {
    const normM = normalize(m);
    if (normM === normMood) {
      score += 10;
    } else if (normM.includes(normMood) || normMood.includes(normM)) {
      score += 5;
    }
  }

  return score;
}

export function recommendFontPairings(industry: string, mood: string): FontPairing[] {
  const scored = FONT_PAIRINGS.map((p) => ({ pairing: p, score: scorePairing(p, industry, mood) }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((s) => s.pairing);
}

export function getFontPairing(id: string): FontPairing | undefined {
  return FONT_PAIRINGS.find((p) => p.id === id);
}

export function listFontPairings(): FontPairing[] {
  return [...FONT_PAIRINGS];
}

export function fontPairingToCSS(pairing: FontPairing): string {
  const lines = [
    `@import url('${pairing.heading.googleFontsUrl}');`,
    `@import url('${pairing.body.googleFontsUrl}');`,
    '',
    ':root {',
    `  --font-heading: '${pairing.heading.fontFamily}', sans-serif;`,
    `  --font-body: '${pairing.body.fontFamily}', sans-serif;`,
    '}',
    '',
    'h1, h2, h3, h4, h5, h6 {',
    `  font-family: var(--font-heading);`,
    '}',
    '',
    'body, p, li, td {',
    `  font-family: var(--font-body);`,
    '}',
  ];
  return lines.join('\n');
}
