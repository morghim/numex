/**
 * Designer MCP: types for design metadata and CRUD.
 * File-based storage under workspace/.numex/designs/<design_id>/.
 */

export type DesignType = 'logo' | 'branding' | 'ui';

export type DesignFormat = 'svg' | 'png' | 'json';

export type LogoStyle =
  | 'minimalist'
  | 'bold'
  | 'playful'
  | 'corporate'
  | 'retro'
  | 'geometric'
  | 'organic'
  | 'modern minimalist';

export type LogoComplexity = 'simple-icon' | 'wordmark' | 'icon+text' | 'monogram';

export type UIComponentType =
  | 'button'
  | 'card'
  | 'input'
  | 'form'
  | 'modal'
  | 'navigation'
  | 'layout'
  | 'hero'
  | 'footer'
  | 'sidebar';

export interface DesignMetadata {
  id: string;
  type: DesignType;
  format: DesignFormat;
  artifactPaths: string[];
  createdAt: string;
  updatedAt: string;
  params?: Record<string, unknown>;
  generatedBy?: 'ai' | 'template';
}

export interface CreateDesignInput {
  id?: string;
  type: DesignType;
  /** Logo: text, shape, primary_color, secondary_color, width, height */
  text?: string;
  shape?: 'circle' | 'square' | 'rounded' | 'hexagon' | 'shield' | 'diamond';
  primary_color?: string;
  secondary_color?: string;
  width?: number;
  height?: number;
  /** AI generation params */
  use_ai?: boolean;
  style?: string;
  industry?: string;
  mood?: string;
  complexity?: string;
  /** Brand kit params */
  tone?: string;
  audience?: string;
  /** UI component params */
  component_type?: string;
  framework?: string;
  css_framework?: string;
  component_description?: string;
  [key: string]: unknown;
}

export interface UpdateDesignInput {
  type?: DesignType;
  text?: string;
  shape?: 'circle' | 'square' | 'rounded' | 'hexagon' | 'shield' | 'diamond';
  primary_color?: string;
  secondary_color?: string;
  width?: number;
  height?: number;
  /** AI refinement */
  feedback?: string;
  use_ai?: boolean;
  style?: string;
  industry?: string;
  mood?: string;
  complexity?: string;
  [key: string]: unknown;
}

// ---------- Brand Kit types ----------

export interface BrandColor {
  hex: string;
  name: string;
}

export interface BrandPalette {
  primary: BrandColor;
  secondary: BrandColor;
  accent: BrandColor;
  neutral: Record<string, string>;
  success: string;
  warning: string;
  error: string;
  info: string;
}

export interface BrandTypography {
  heading: { fontFamily: string; weights: number[] };
  body: { fontFamily: string; weights: number[] };
  caption: { fontFamily: string; weights: number[] };
  scale: Record<string, string>;
}

export interface BrandKitOutput {
  palette: BrandPalette;
  typography: BrandTypography;
  spacing: { unit: string; scale: number[] };
  borderRadius: Record<string, string>;
  logoUsage: {
    minSize: string;
    clearSpace: string;
    donts: string[];
  };
}

// ---------- Design Review types ----------

export interface DesignReviewOutput {
  overallScore: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  accessibility: { contrastPass: boolean; notes: string };
  suggestions: string[];
}

// ---------- UI Component types ----------

export interface UIComponentInput {
  componentType: UIComponentType | string;
  framework: 'react' | 'vue' | 'nextjs' | 'svelte' | 'html';
  cssFramework: 'tailwind' | 'css-modules' | 'plain';
  description?: string;
  brandColors?: string[];
}

export interface UIComponentOutput {
  componentType: string;
  framework: string;
  code: string;
  filename: string;
}
