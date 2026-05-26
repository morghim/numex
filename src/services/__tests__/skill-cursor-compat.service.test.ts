/**
 * Unit tests for Cursor compatibility check (Phase 6).
 */

import { describe, it, expect } from 'vitest';
import { checkCursorCompatibility } from '../skill-cursor-compat.service.js';

describe('skill-cursor-compat.service', () => {
  it('should be compatible when frontmatter has name and description', () => {
    const content = `---
name: my-skill
description: A useful skill
---
# My Skill

Body here.
`;
    const result = checkCursorCompatibility(content, {
      name: 'my-skill',
      description: 'A useful skill',
      instructions: [],
    } as any);

    expect(result.compatible).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should be incompatible when name is missing in frontmatter', () => {
    const content = `---
description: Only description
---
# No name in frontmatter
`;
    const result = checkCursorCompatibility(content, null);

    expect(result.compatible).toBe(false);
    expect(result.errors.some((e) => e.includes('name'))).toBe(true);
  });

  it('should be incompatible when description is missing in frontmatter', () => {
    const content = `---
name: foo
---
# Foo
`;
    const result = checkCursorCompatibility(content, { name: 'foo', description: '', instructions: [] } as any);

    expect(result.compatible).toBe(false);
    expect(result.errors.some((e) => e.includes('description'))).toBe(true);
  });

  it('should warn when parsed description is empty', () => {
    const content = `---
name: x
description: 
---
`;
    const result = checkCursorCompatibility(content, { name: 'x', description: '', instructions: [] } as any);

    expect(result.warnings.some((w) => w.toLowerCase().includes('description'))).toBe(true);
  });
});
