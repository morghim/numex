/**
 * Cursor compatibility check for skills (Phase 6).
 * Validates structure: required frontmatter and allowed sections.
 */

import type { SkillDefinition } from './skill.service.js';
import type { CursorCompatibilityResult } from './skill-discovery/types.js';

const REQUIRED_FRONTMATTER_KEYS = ['name', 'description'];

/**
 * Check if skill content has valid frontmatter with name and description.
 */
function hasRequiredFrontmatter(content: string): { name: boolean; description: boolean } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return { name: false, description: false };
  const block = match[1];
  let name = false;
  let description = false;
  for (const line of block.split('\n')) {
    if (/^name\s*:/i.test(line.trim())) name = true;
    if (/^description\s*:/i.test(line.trim())) description = true;
  }
  return { name, description };
}

/**
 * Validate skill for Cursor compatibility (Phase 6).
 */
export function checkCursorCompatibility(
  content: string,
  parsed: SkillDefinition | null
): CursorCompatibilityResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const front = hasRequiredFrontmatter(content);
  if (!front.name) errors.push('Missing frontmatter: name');
  if (!front.description) errors.push('Missing frontmatter: description');

  if (parsed) {
    if (!parsed.name?.trim()) errors.push('Skill name is empty');
    if (!parsed.description?.trim()) warnings.push('Skill description is empty or missing');
  }

  return {
    compatible: errors.length === 0,
    errors,
    warnings,
  };
}
