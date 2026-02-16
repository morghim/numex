/**
 * CLI workspace path resolution
 */

import * as path from 'path';

/** Resolve workspace path from options or cwd. */
export function resolveWorkspace(options: { workspace?: string }): string {
  return path.resolve(options.workspace ?? process.cwd());
}
