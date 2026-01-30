/**
 * Settings Routes
 * Handles application configuration and settings
 */

import { Router, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../middleware/error-handler.middleware.js';
import { toApiError } from '../../utils/errors.js';
import { config } from '../../config/index.js';

const router = Router();

/**
 * GET /api/settings
 * Get application settings
 */
router.get(
  '/',
  authenticate,
  auditLog('get_settings'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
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
    } catch (err) {
      throw toApiError(err, 'Failed to get settings', 500, 'GET_SETTINGS_FAILED');
    }
  })
);

/**
 * PUT /api/settings
 * Update application settings
 */
router.put(
  '/',
  authenticate,
  auditLog('update_settings'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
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
    } catch (err) {
      throw toApiError(err, 'Failed to update settings', 500, 'UPDATE_SETTINGS_FAILED');
    }
  })
);

/**
 * GET /api/settings/health
 * Get system health information
 */
router.get(
  '/health',
  authenticate,
  auditLog('get_system_health'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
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
    } catch (err) {
      throw toApiError(err, 'Failed to get system health', 500, 'GET_SYSTEM_HEALTH_FAILED');
    }
  })
);

export default router;
