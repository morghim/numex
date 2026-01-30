/**
 * Workspace permissions service
 * Handles setting proper permissions for agent CLI on workspace directories
 */

import { promises as fs } from 'fs';
import { execCommand } from '../utils/shell.js';
import { logger } from '../utils/logger.js';

export class WorkspacePermissionsService {
  /**
   * Set proper permissions for agent CLI on workspace directory
   * Ensures the agent can read/write files in the workspace
   */
  async setWorkspacePermissions(workspacePath: string, owner?: string): Promise<void> {
    try {
      logger.info(`🔐 Setting permissions for workspace: ${workspacePath}`);

      // Get current user if owner not specified
      const currentOwner = owner || process.env.USER || 'github';
      
      // Set ownership to current user (or specified owner)
      // This ensures the agent process (running as same user) has full access
      try {
        const chownCmd = `chown -R ${currentOwner}:${currentOwner} "${workspacePath}"`;
        await execCommand(chownCmd);
        logger.info(`✅ Set ownership to ${currentOwner}:${currentOwner}`);
      } catch (e) {
        logger.warn(`⚠️ Could not change ownership (may need sudo): ${e}`);
        // Continue with permissions even if chown fails
      }

      // Set directory permissions: 755 (rwxr-xr-x) for directories
      // This allows owner full access, others read+execute
      try {
        const findDirsCmd = `find "${workspacePath}" -type d -exec chmod 755 {} \\;`;
        await execCommand(findDirsCmd);
        logger.info(`✅ Set directory permissions to 755`);
      } catch (e) {
        logger.warn(`⚠️ Could not set directory permissions: ${e}`);
      }

      // Set file permissions: 644 (rw-r--r--) for files
      // This allows owner read+write, others read-only
      try {
        const findFilesCmd = `find "${workspacePath}" -type f -exec chmod 644 {} \\;`;
        await execCommand(findFilesCmd);
        logger.info(`✅ Set file permissions to 644`);
      } catch (e) {
        logger.warn(`⚠️ Could not set file permissions: ${e}`);
      }

      // Make executable files executable (preserve +x for scripts)
      try {
        const execFilesCmd = `find "${workspacePath}" -type f \\( -name "*.sh" -o -name "*.py" -o -name "*.js" -o -name "*.ts" -o -perm /111 \\) -exec chmod +x {} \\;`;
        await execCommand(execFilesCmd);
        logger.info(`✅ Set executable permissions for scripts`);
      } catch (e) {
        logger.warn(`⚠️ Could not set executable permissions: ${e}`);
      }

      // Ensure .git directory has proper permissions (important for git operations)
      try {
        const gitDir = `${workspacePath}/.git`;
        await fs.access(gitDir);
        const gitChmodCmd = `chmod -R 755 "${gitDir}"`;
        await execCommand(gitChmodCmd);
        logger.info(`✅ Set .git directory permissions`);
      } catch (e) {
        // .git may not exist, that's okay
      }

      logger.info(`✅ Workspace permissions set successfully for: ${workspacePath}`);
    } catch (e) {
      logger.error(`❌ Error setting workspace permissions: ${e}`);
      // Don't throw - permissions are best effort, agent might still work
    }
  }

  /**
   * Verify workspace permissions are correct
   */
  async verifyWorkspacePermissions(workspacePath: string): Promise<boolean> {
    try {
      // Check if we can read the directory
      await fs.access(workspacePath, fs.constants.R_OK);
      
      // Check if we can write to the directory
      const testFile = `${workspacePath}/.permission-test-${Date.now()}`;
      try {
        await fs.writeFile(testFile, 'test');
        await fs.unlink(testFile);
        logger.info(`✅ Workspace permissions verified: read/write access`);
        return true;
      } catch {
        logger.warn(`⚠️ Workspace permissions issue: cannot write to ${workspacePath}`);
        return false;
      }
    } catch (e) {
      logger.error(`❌ Error verifying workspace permissions: ${e}`);
      return false;
    }
  }

  /**
   * Get recommended permissions for workspace
   */
  getRecommendedPermissions(): {
    directories: string;
    files: string;
    owner: string;
  } {
    return {
      directories: '755', // rwxr-xr-x
      files: '644', // rw-r--r--
      owner: process.env.USER || 'github',
    };
  }
}

// Export singleton instance
export const workspacePermissions = new WorkspacePermissionsService();
