/**
 * Unified Server
 * Routes API, Webhooks, and UI
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import { join } from 'path';
import { existsSync } from 'fs';
import cookieParser from 'cookie-parser';
import { config } from './config/index.js';
import { securityHeaders, apiRateLimit, configureCORS, sanitizeInput } from './middleware/security.middleware.js';
import apiRoutes from './api/routes/index.js';
import webhookRoutes from './api/routes/webhook.routes.js';
import workspaceWebhookRoutes from './api/routes/workspace-webhook.routes.js';
import { sessionManager } from './services/session-manager.js';
import { logger } from './utils/logger.js';
import { requestLogger } from './api/middleware/request-logger.middleware.js';

const app: Express = express();

// Trust proxy - Required when running behind nginx or other reverse proxy
// This allows Express to properly read X-Forwarded-For headers
app.set('trust proxy', true);

// ============================================================================
// REQUEST LOGGER - MUST BE FIRST MIDDLEWARE (runs for ALL requests)
// ============================================================================
app.use(requestLogger);

// ============================================================================
// Middleware Configuration
// ============================================================================

// CORS configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
  : ['http://localhost:5173', 'http://localhost:3000', 'http://localhost:8081'];

// Helper to check if path is a webhook route
function isWebhookPath(path: string): boolean {
  return (
    path.startsWith('/github/event') ||
    path.startsWith('/event/github') ||
    /^\/api\/[^/]+\/github\/event/.test(path) // workspace-specific webhook
  );
}

// Apply CORS to non-webhook routes
app.use((req, res, next) => {
  if (isWebhookPath(req.path)) {
    return next();
  }
  configureCORS(allowedOrigins)(req, res, next);
});

// Cookie parser (needed for authentication)
app.use(cookieParser());

// Body parsing - webhooks need raw body for signature verification
app.use((req, res, next) => {
  if (isWebhookPath(req.path)) {
    express.raw({ type: 'application/json' })(req, res, next);
  } else {
    express.json({ limit: '10mb' })(req, res, next);
    express.urlencoded({ extended: true, limit: '10mb' })(req, res, next);
  }
});

// Input sanitization (skip webhooks)
app.use((req, res, next) => {
  if (isWebhookPath(req.path)) {
    return next();
  }
  sanitizeInput(req, res, next);
});

// Security headers (skip webhooks)
app.use((req, res, next) => {
  if (isWebhookPath(req.path)) {
    return next();
  }
  securityHeaders(req, res, next);
});

// Rate limiting (API routes only, skip webhooks)
app.use((req, res, next) => {
  if (
    isWebhookPath(req.path) ||
    req.path.startsWith('/health') ||
    req.path.startsWith('/assets') ||
    req.path === '/' ||
    !req.path.startsWith('/api')
  ) {
    return next();
  }
  if (req.path.startsWith('/api')) {
    apiRateLimit(req, res, next);
  } else {
    next();
  }
});

// ============================================================================
// Routes
// ============================================================================

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    workspace: config.workspacePath,
    snapshotsDir: config.snapshotsDir,
    sessionsFile: config.sessionsFile,
    timestamp: new Date().toISOString(),
  });
});

// Test endpoint to verify logging works
app.get('/test-log', (req: Request, res: Response) => {
  logger.info('Test endpoint called - logging works!', { 
    requestId: (req as any).requestId,
    path: req.path 
  });
  res.status(200).json({ message: 'Logging test successful', timestamp: new Date().toISOString() });
});

// Workspace-specific webhook routes: /api/:workspace_name/github/event
// This must be registered BEFORE the general /api route to ensure proper matching
// This allows each workspace to have its own dedicated GitHub webhook endpoint
logger.info('Registering workspace webhook route', { path: '/api/:workspace_name/github' });
app.use('/api/:workspace_name/github', (req, res, next) => {
  logger.debug('Workspace webhook route matched', {
    method: req.method,
    path: req.path,
    params: req.params,
    requestId: (req as any).requestId,
  });
  workspaceWebhookRoutes(req, res, next);
});

// API routes (must be before UI catch-all)
logger.info('Registering general API route', { path: '/api' });
app.use('/api', (req, res, next) => {
  logger.warn('General /api route matched (should not happen for workspace webhooks)', {
    method: req.method,
    path: req.path,
    requestId: (req as any).requestId,
  });
  apiRoutes(req, res, next);
});

// Simple test route to verify routing works
app.get('/test-simple', (req: Request, res: Response) => {
  logger.info('Test route called', { requestId: (req as any).requestId });
  res.send('Test route working!');
});

// ============================================================================
// UI Static File Serving
// ============================================================================

const frontendBuildPath = join(process.cwd(), 'frontend', 'dist');
logger.debug('Checking frontend build', { path: frontendBuildPath, exists: existsSync(frontendBuildPath) });

if (existsSync(frontendBuildPath)) {
  logger.info('Frontend build found', { path: frontendBuildPath });
  
  // Serve static assets
  app.use('/assets', express.static(join(frontendBuildPath, 'assets')));
  
  // Serve index.html for all non-API/webhook GET requests (SPA routing)
  // This MUST be the last route registered to catch all remaining GET requests
  app.get('*', (req: Request, res: Response) => {
    logger.debug('UI route called', { method: req.method, path: req.path, requestId: (req as any).requestId });
    
    // Skip API, webhook, and health routes
    if (
      req.path.startsWith('/api') ||
      isWebhookPath(req.path) ||
      req.path === '/health'
    ) {
      logger.debug('UI route skipped', { path: req.path, requestId: (req as any).requestId });
      // Don't handle - let 404 handler deal with it
      return;
    }
    
    logger.debug('Serving index.html', { path: req.path, requestId: (req as any).requestId });
    
    const indexPath = join(frontendBuildPath, 'index.html');
    
    if (!existsSync(indexPath)) {
      logger.error('Frontend index.html not found', { path: indexPath, requestId: (req as any).requestId });
      if (!res.headersSent) {
        return res.status(500).send('Frontend index.html not found');
      }
      return;
    }
    
    // Read and send file synchronously - this sends response immediately
    try {
      const { readFileSync } = require('fs');
      const fileContent = readFileSync(indexPath, 'utf8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(fileContent);
      logger.debug('Successfully served UI', { path: req.path, requestId: (req as any).requestId });
    } catch (error: any) {
      logger.error('Error reading frontend file', { 
        error: error.message, 
        stack: error.stack,
        path: indexPath,
        requestId: (req as any).requestId 
      });
      if (!res.headersSent && !res.writableEnded) {
        res.status(500).send('Error loading application');
      }
    }
  });
} else {
  logger.warn('Frontend build not found', { 
    path: frontendBuildPath,
    message: 'Run "npm run build:ui" to build the UI. Serving API only.',
  });
  
  // 404 handler for non-API routes
  app.get('*', (req: Request, res: Response) => {
    if (
      req.path.startsWith('/api') ||
      isWebhookPath(req.path) ||
      req.path === '/health'
    ) {
      if (!res.headersSent) {
        return res.status(404).json({ error: 'Not found', path: req.path });
      }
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
          <p>Webhook endpoint: <a href="/github/event">/github/event</a></p>
        </body>
      </html>
    `);
  });
}

// Webhook routes (POST only, won't interfere with GET requests)
app.post('/github/event', webhookRoutes);
app.post('/event/github', webhookRoutes);

// ============================================================================
// Error Handling
// ============================================================================

  // 404 handler (only for requests that haven't been handled)
  // This should only catch requests that weren't handled by routes above
app.use((req: Request, res: Response) => {
  // Skip if response already sent or ended
  if (res.headersSent || res.writableEnded || res.finished) {
    return;
  }
  
  logger.warn('Request not handled by any route', {
    method: req.method,
    path: req.path,
    originalUrl: req.originalUrl,
    routeMatched: req.route ? 'YES' : 'NO',
    responseSent: res.headersSent,
    requestId: (req as any).requestId,
  });
  res.status(404).json({ error: 'Not found', path: req.path });
});

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  logger.error('Server error', {
    error: err.message,
    stack: err.stack,
    method: req.method,
    path: req.path,
    requestId: (req as any).requestId,
  });
  if (!res.headersSent) {
    res.status(500).json({
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? err.message : undefined,
    });
  }
});

// ============================================================================
// Server Startup
// ============================================================================

/**
 * Start the unified server
 */
export async function startServer(): Promise<void> {
  return new Promise((resolve) => {
    app.listen(config.port, async () => {
      logger.info('Server started', {
        port: config.port,
        workspacePath: config.workspacePath,
        snapshotsDir: config.snapshotsDir,
        sessionsFile: config.sessionsFile,
        environment: process.env.NODE_ENV || 'development',
        logLevel: process.env.LOG_LEVEL || 'info',
      });

      logger.info('Server endpoints', {
        ui: `http://localhost:${config.port}/`,
        api: `http://localhost:${config.port}/api`,
        webhook: `http://localhost:${config.port}/github/event`,
        workspaceWebhook: `http://localhost:${config.port}/api/{workspace_name}/github/event`,
        health: `http://localhost:${config.port}/health`,
      });

      // Ensure snapshots directory exists
      try {
        const { promises: fs } = await import('fs');
        await fs.mkdir(config.snapshotsDir, { recursive: true });
        logger.info('Snapshots directory ready', { path: config.snapshotsDir });
      } catch (e: any) {
        logger.error('Error creating snapshots directory', { 
          error: e.message, 
          stack: e.stack,
          path: config.snapshotsDir 
        });
      }

      // Initialize sessions file
      await sessionManager.initialize();

      resolve();
    });
  });
}

export default app;
