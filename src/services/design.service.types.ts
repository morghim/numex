/**
 * Designer MCP: types for design metadata and CRUD.
 * File-based storage under workspace/.numex/designs/<design_id>/.
 */

export type DesignType = 'logo' | 'branding' | 'ui';

export type DesignFormat = 'svg' | 'png';

export interface DesignMetadata {
  id: string;
  type: DesignType;
  format: DesignFormat;
  artifactPaths: string[];
  createdAt: string;
  updatedAt: string;
  params?: Record<string, unknown>;
}

export interface CreateDesignInput {
  id?: string;
  type: DesignType;
  /** Logo: text, shape, primary_color, secondary_color, width, height */
  text?: string;
  shape?: 'circle' | 'square' | 'rounded';
  primary_color?: string;
  secondary_color?: string;
  width?: number;
  height?: number;
  [key: string]: unknown;
}

export interface UpdateDesignInput {
  type?: DesignType;
  text?: string;
  shape?: 'circle' | 'square' | 'rounded';
  primary_color?: string;
  secondary_color?: string;
  width?: number;
  height?: number;
  [key: string]: unknown;
}
