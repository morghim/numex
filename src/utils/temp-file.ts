/**
 * Temporary file helper for shell commands that need body-file / input file
 */

import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';

export async function withTempFile(
  contents: string,
  prefix: string
): Promise<{ filePath: string; cleanup: () => Promise<void> }> {
  const dir = os.tmpdir();
  const filePath = path.join(dir, `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}.txt`);
  await fs.writeFile(filePath, contents, 'utf-8');
  return {
    filePath,
    cleanup: async () => {
      try {
        await fs.rm(filePath, { force: true });
      } catch {
        // ignore
      }
    },
  };
}
