/**
 * GitHub Activities: PR fix lock (file-based lock for concurrent /fix-pr)
 */

import { logger } from '../../utils/logger.js';

const PR_FIX_LOCKS_DIR = '/tmp/numrh-pr-fix-locks';

/**
 * Acquire a lock for a PR fix operation.
 * Returns { acquired: true } if lock was acquired, { acquired: false } if another fix is running.
 */
export async function acquirePRFixLockActivity(
  repo: string,
  prNumber: number
): Promise<{ acquired: boolean }> {
  const { promises: fs } = await import('fs');
  const { join } = await import('path');

  try {
    await fs.mkdir(PR_FIX_LOCKS_DIR, { recursive: true });

    const lockKey = `${repo.replace(/\//g, '_')}_pr${prNumber}`;
    const lockFile = join(PR_FIX_LOCKS_DIR, `${lockKey}.lock`);

    // Check if lock file exists and is recent (within 30 min — stale lock protection)
    try {
      const stat = await fs.stat(lockFile);
      const ageMs = Date.now() - stat.mtimeMs;
      const STALE_THRESHOLD_MS = 30 * 60 * 1000; // 30 minutes

      if (ageMs < STALE_THRESHOLD_MS) {
        logger.warn(`🔒 [Activity] PR fix lock already held for ${repo}#${prNumber} (age: ${Math.round(ageMs / 1000)}s)`);
        return { acquired: false };
      } else {
        logger.info(`🔒 [Activity] Stale lock found for ${repo}#${prNumber} (age: ${Math.round(ageMs / 1000)}s), overriding`);
      }
    } catch {
      // Lock file doesn't exist — we can acquire
    }

    // Write lock file
    await fs.writeFile(lockFile, JSON.stringify({
      repo,
      prNumber,
      acquiredAt: new Date().toISOString(),
      pid: process.pid,
    }), 'utf-8');

    logger.info(`🔒 [Activity] PR fix lock acquired for ${repo}#${prNumber}`);
    return { acquired: true };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.warn(`⚠️ [Activity] Lock acquisition error (non-fatal): ${msg}`);
    return { acquired: true };
  }
}

/**
 * Release a PR fix lock.
 */
export async function releasePRFixLockActivity(
  repo: string,
  prNumber: number
): Promise<void> {
  const { join } = await import('path');

  try {
    const { promises: fs } = await import('fs');
    const lockKey = `${repo.replace(/\//g, '_')}_pr${prNumber}`;
    const lockFile = join(PR_FIX_LOCKS_DIR, `${lockKey}.lock`);
    await fs.unlink(lockFile);
    logger.info(`🔓 [Activity] PR fix lock released for ${repo}#${prNumber}`);
  } catch {
    // Lock file already gone — fine
  }
}
