/**
 * Workspace Ecosystem Detector (Issue #83)
 *
 * Detects which language/ecosystem manifests exist in a workspace root.
 * No external dependencies — uses only Node fs/path.
 * Used by build activities to choose the right build/test runner (Node, Python, Go, Rust, Makefile).
 */

import { promises as fs } from 'fs';
import path from 'path';

export type EcosystemType = 'node' | 'python' | 'go' | 'rust' | 'make';

export interface EcosystemInfo {
  type: EcosystemType;
  /** Tool hint when relevant: e.g. 'poetry' | 'pip' for python */
  tool?: string;
}

export interface DetectEcosystemsResult {
  /** All detected ecosystems (may be multiple in polyglot repos) */
  ecosystems: EcosystemInfo[];
  /** Preferred ecosystem for build/test; null if none detected */
  primary: EcosystemType | null;
}

/** Manifest files we check (relative to workspace root). */
const MANIFESTS: Array<{ file: string; type: EcosystemType; tool?: string }> = [
  { file: 'package.json', type: 'node' },
  { file: 'go.mod', type: 'go' },
  { file: 'Cargo.toml', type: 'rust' },
  { file: 'pyproject.toml', type: 'python', tool: 'poetry' },
  { file: 'requirements.txt', type: 'python', tool: 'pip' },
  { file: 'requirements-dev.txt', type: 'python', tool: 'pip' },
  { file: 'Pipfile', type: 'python', tool: 'pipenv' },
  { file: 'Makefile', type: 'make' },
];

/** Priority order for choosing primary ecosystem (first detected wins). */
const PRIMARY_PRIORITY: EcosystemType[] = ['node', 'go', 'rust', 'python', 'make'];

async function fileExists(dir: string, file: string): Promise<boolean> {
  try {
    await fs.access(path.join(dir, file));
    return true;
  } catch {
    return false;
  }
}

/**
 * Detect which ecosystems are present in the workspace.
 * Scans only the workspace root for manifest files (no glob, no recursion).
 */
export async function detectEcosystems(workspacePath: string): Promise<DetectEcosystemsResult> {
  const resolved = path.resolve(workspacePath);
  const seen = new Set<EcosystemType>();
  const ecosystems: EcosystemInfo[] = [];

  for (const { file, type, tool } of MANIFESTS) {
    const exists = await fileExists(resolved, file);
    if (!exists) continue;
    if (!seen.has(type)) {
      seen.add(type);
      ecosystems.push({ type, ...(tool ? { tool } : {}) });
    } else if (tool) {
      // Already added this type; optionally upgrade tool (e.g. poetry over pip)
      const idx = ecosystems.findIndex((e) => e.type === type);
      if (idx >= 0 && !ecosystems[idx].tool) {
        ecosystems[idx] = { ...ecosystems[idx], tool };
      }
    }
  }

  // Primary: first in priority order that we detected
  let primary: EcosystemType | null = null;
  for (const t of PRIMARY_PRIORITY) {
    if (seen.has(t)) {
      primary = t;
      break;
    }
  }

  return { ecosystems, primary };
}
