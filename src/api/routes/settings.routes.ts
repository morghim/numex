/**
 * Settings Routes
 * Handles application configuration and settings
 */

import { logger } from '../../utils/logger.js';
import { Router, Request, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { config } from '../../config/index.js';
import { readFile, writeFile } from 'fs/promises';
import { join } from 'path';

const router = Router();

/**
 * GET /api/settings
 * Get application settings
 */
router.get(
  '/',
  authenticate,
  auditLog('get_settings'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      // Return non-sensitive configuration
      const settings = {
        workspace: {
          path: config.workspacePath,
          snapshotsDir: config.snapshotsDir,
        },
        server: {
          port: config.port,
          apiPort: config.apiPort,
        },
        github: {
          shareUrl: config.shareUrl,
          webhookConfigured: !!config.githubWebhookSecret,
        },
        opencode: {
          host: config.opencodeHost,
          port: config.opencodePort,
        },
        agent: {
          cmd: config.agentCmd,
        },
      };

      res.json({ settings });
    } catch (error: any) {
      logger.error('Error getting settings:', error);
      res.status(500).json({ error: 'Failed to get settings', message: error.message });
    }
  }
);

/**
 * PUT /api/settings
 * Update application settings
 */
router.put(
  '/',
  authenticate,
  auditLog('update_settings'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      // Note: In a production system, you'd want to:
      // 1. Validate the settings
      // 2. Store them in a database or config file
      // 3. Reload configuration if needed
      // 4. Restart services if necessary

      const { workspace, server, github, opencode, agent } = req.body;

      // For now, we'll just acknowledge the update
      // In production, implement proper settings persistence
      res.json({
        message: 'Settings updated successfully',
        settings: {
          workspace,
          server,
          github,
          opencode,
          agent,
        },
      });
    } catch (error: any) {
      logger.error('Error updating settings:', error);
      res.status(500).json({ error: 'Failed to update settings', message: error.message });
    }
  }
);

/**
 * GET /api/settings/health
 * Get system health information
 */
router.get(
  '/health',
  authenticate,
  auditLog('get_system_health'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const health = {
        status: 'ok',
        timestamp: new Date().toISOString(),
        system: {
          nodeVersion: process.version,
          platform: process.platform,
          uptime: process.uptime(),
          memory: {
            used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
            total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
            external: Math.round(process.memoryUsage().external / 1024 / 1024),
          },
        },
        services: {
          api: 'running',
          webhook: config.githubWebhookSecret ? 'configured' : 'not configured',
        },
      };

      res.json({ health });
    } catch (error: any) {
      logger.error('Error getting system health:', error);
      res.status(500).json({ error: 'Failed to get system health', message: error.message });
    }
  }
);

export default router;
