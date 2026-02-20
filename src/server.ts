/**
 * Unified Server
 * Routes API, Webhooks, and UI through a single Express app.
 * Uses the shared server factory for consistent middleware configuration.
 */

import { join } from 'path';
import { existsSync, readFileSync } from 'fs';
import { Request, Response } from 'express';
import { config } from './config/index.js';
import { assertConfigValid } from './config/validate.js';
import { createServer, applyRateLimiting, applyErrorHandling, applyHealthCheck } from './server/server.factory.js';
import apiRoutes from './api/routes/index.js';
import webhookRoutes from './api/routes/webhook.routes.js';
import workspaceWebhookRoutes from './api/routes/workspace-webhook.routes.js';
import { sessionManager } from './services/session-manager.js';
import { registerDefaultTemplates } from './services/prompt-template.service.js';
import { logger } from './utils/logger.js';

/**
 * Helper to check if path is a webhook route.
 */
function isWebhookPath(path: string): boolean {
  return (
    path.startsWith('/github/event') ||
    path.startsWith('/event/github') ||
    /^\/api\/[^/]+\/github\/event/.test(path)
  );
}

// Create app with shared middleware
const app = createServer({
  allowedOrigins: ['http://localhost:5173', 'http://localhost:3000', 'http://localhost:8081'],
  rawBodyPaths: [isWebhookPath],
});

// Rate limiting (API routes only)
applyRateLimiting(app);

// ============================================================================
// Health check
// ============================================================================
applyHealthCheck(app, {
  workspace: config.workspacePath,
  snapshotsDir: config.snapshotsDir,
  sessionsFile: config.sessionsFile,
});

// ============================================================================
// Routes
// ============================================================================

// Workspace-specific webhook routes (BEFORE general /api)
app.use('/api/:workspace_name/github', workspaceWebhookRoutes);

// API routes
app.use('/api', apiRoutes);

// Webhook routes (POST only)
app.post('/github/event', webhookRoutes);
app.post('/event/github', webhookRoutes);

// ============================================================================
// UI Static File Serving
// ============================================================================
const frontendBuildPath = join(process.cwd(), 'frontend', 'dist');

if (existsSync(frontendBuildPath)) {
  const express = await import('express');
  app.use('/assets', express.default.static(join(frontendBuildPath, 'assets')));

  // SPA catch-all — must be last GET route
  app.get('*', (req: Request, res: Response) => {
    const path = req.path ?? '';
    if (path.startsWith('/api') || isWebhookPath(path) || path === '/health') {
      return; // Let 404 handler deal with it
    }
    const indexPath = join(frontendBuildPath, 'index.html');
    if (!existsSync(indexPath)) {
      if (!res.headersSent) res.status(500).send('Frontend index.html not found');
      return;
    }
    try {
      const fileContent = readFileSync(indexPath, 'utf8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(fileContent);
    } catch (error: any) {
      logger.error('Error reading index.html', { error: error.message });
      if (!res.headersSent && !res.writableEnded) {
        res.status(500).send('Error loading application');
      }
    }
  });
} else {
  logger.warn(`Frontend build not found at ${frontendBuildPath}. Run 'npm run build:ui' to build the UI.`);

  app.get('*', (req: Request, res: Response) => {
    const path = req.path ?? '';
    if (path.startsWith('/api') || isWebhookPath(path) || path === '/health') {
      if (!res.headersSent) res.status(404).json({ error: 'Not found', path });
      return;
    }
    res.status(404).send(`
      <html>
        <head><title>OpenCode Bridge</title></head>
        <body>
          <h1>OpenCode Bridge API Server</h1>
          <p>Frontend UI not built. Please run:</p>
          <pre>npm run build:ui</pre>
          <p>API is available at <a href="/api">/api</a></p>
        </body>
      </html>
    `);
  });
}

// ============================================================================
// Error Handling
// ============================================================================
applyErrorHandling(app);

// ============================================================================
// Server Startup
// ============================================================================
export async function startServer(): Promise<void> {
  // Validate configuration before binding the port
  assertConfigValid();

  return new Promise((resolve) => {
    app.listen(config.port, async () => {
      if (config.promptTemplatesEnabled) {
        registerDefaultTemplates();
      }
      logger.info(`OpenCode Bridge Server Active on http://localhost:${config.port}`, {
        workspace: config.workspacePath,
        snapshots: config.snapshotsDir,
        sessions: config.sessionsFile,
      });
      logger.info(`  UI: http://localhost:${config.port}/`);
      logger.info(`  API: http://localhost:${config.port}/api`);
      logger.info(`  Webhook: http://localhost:${config.port}/github/event`);
      logger.info(`  Health: http://localhost:${config.port}/health`);

      // Ensure snapshots directory exists
      try {
        const { promises: fs } = await import('fs');
        await fs.mkdir(config.snapshotsDir, { recursive: true });
      } catch (e) {
        logger.error(`Error creating snapshots directory: ${e}`);
      }

      await sessionManager.initialize();
      resolve();
    });
  });
}

export default app;
