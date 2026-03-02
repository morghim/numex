/**
 * API Server
 * Standalone Express server for management UI API.
 * Uses the shared server factory for consistent middleware configuration.
 */

import { join } from 'path';
import { config } from '../config/index.js';
import { assertConfigValid } from '../config/validate.js';
import { createServer, applyErrorHandling, applyHealthCheck } from '../server/server.factory.js';
import { apiRateLimit } from '../middleware/security.middleware.js';
import { errorHandler } from './middleware/error-handler.middleware.js';
import { requestLogger } from './middleware/request-logger.middleware.js';
import { logger } from '../utils/logger.js';
import apiRoutes from './routes/index.js';
import workspaceWebhookRoutes from './routes/workspace-webhook.routes.js';

/**
 * Check if path is a workspace webhook route.
 */
function isWorkspaceWebhookPath(path: string): boolean {
  return /^\/api\/[^/]+\/github\/event/.test(path);
}

// Create app with shared middleware
const app = createServer({
  allowedOrigins: ['http://localhost:3000', 'http://localhost:5173'],
  rawBodyPaths: [isWorkspaceWebhookPath],
});

// Request logging middleware
app.use(requestLogger);

// Rate limiting
app.use('/api', apiRateLimit);

// Workspace-specific webhook routes (BEFORE general /api)
app.use('/api/:workspace_name/github', workspaceWebhookRoutes);

// API routes
app.use('/api', apiRoutes);

// Health check
applyHealthCheck(app);

// Error handling
app.use(errorHandler);
applyErrorHandling(app);

/**
 * Start API server
 */
export function startAPIServer(): void {
  assertConfigValid();

  const port = config.apiPort || 3001;
  const logDir = process.env.LOG_DIR || (process.env.DOCKER_CONTAINER ? '/app/logs' : join(process.cwd(), 'logs'));

  app.listen(port, () => {
    logger.info(`API Server running on http://localhost:${port}`, { logDir });
  });
}

export default app;
