/**
 * API Server
 * Express server for management UI API
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import { join } from 'path';
import { config } from '../config/index.js';
import { securityHeaders, apiRateLimit, configureCORS, sanitizeInput } from '../middleware/security.middleware.js';
import { errorHandler } from './middleware/error-handler.middleware.js';
import { requestLogger } from './middleware/request-logger.middleware.js';
import { logger } from '../utils/logger.js';
import apiRoutes from './routes/index.js';
import workspaceWebhookRoutes from './routes/workspace-webhook.routes.js';

const app: Express = express();

// Trust proxy - Required when running behind nginx or other reverse proxy
// This allows Express to properly read X-Forwarded-For headers
app.set('trust proxy', true);

// Security middleware (must be first)
app.use(securityHeaders);

// CORS configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
  : ['http://localhost:3000', 'http://localhost:5173'];

app.use(configureCORS(allowedOrigins));

// Body parsing - webhooks need raw body for signature verification
// MUST be before request logger to avoid reading body
// Create both parsers
const rawBodyParser = express.raw({ type: 'application/json' });
const jsonBodyParser = express.json({ limit: '10mb' });
const urlencodedParser = express.urlencoded({ extended: true, limit: '10mb' });

// Conditional body parsing middleware
app.use((req, res, next) => {
  // Check if this is a workspace webhook route using originalUrl (before route matching)
  const url = req.originalUrl || req.path;
  const isWebhookRoute = /^\/api\/[^/]+\/github\/event/.test(url);
  
  if (isWebhookRoute) {
    // Use raw body parser for webhook signature verification
    rawBodyParser(req, res, next);
  } else {
    // Use JSON parser for regular API routes
    jsonBodyParser(req, res, () => {
      urlencodedParser(req, res, next);
    });
  }
});

// Request logging middleware (after body parsing to log parsed body)
app.use(requestLogger);

// Input sanitization (skip webhooks to preserve raw body)
app.use((req, res, next) => {
  const url = req.originalUrl || req.path;
  const isWebhookRoute = /^\/api\/[^/]+\/github\/event/.test(url);
  
  if (isWebhookRoute) {
    // Skip sanitization for webhooks to preserve raw body
    next();
  } else {
    sanitizeInput(req, res, next);
  }
});

// Rate limiting
app.use('/api', apiRateLimit);

// Workspace-specific webhook routes: /api/:workspace_name/github/event
// This must be registered BEFORE the general /api route to ensure proper matching
app.use('/api/:workspace_name/github', workspaceWebhookRoutes);

// API routes
app.use('/api', apiRoutes);

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req: Request, res: Response) => {
  logger.warn('404 Not Found', { path: req.path, method: req.method });
  res.status(404).json({ error: 'Not found' });
});

// Error handler (must be last)
app.use(errorHandler);

/**
 * Start API server
 */
export function startAPIServer(): void {
  const port = config.apiPort || 3001;
  const logDir = process.env.LOG_DIR || (process.env.DOCKER_CONTAINER ? '/app/logs' : join(process.cwd(), 'logs'));

  app.listen(port, () => {
    logger.info(`✅ API Server running on http://localhost:${port}`);
    logger.info(`   Health check: http://localhost:${port}/health`);
    logger.info(`   Log directory: ${logDir}`);
  });
}

export default app;
