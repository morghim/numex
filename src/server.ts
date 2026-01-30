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

const app: Express = express();

// Trust proxy - Required when running behind nginx or other reverse proxy
// This allows Express to properly read X-Forwarded-For headers
app.set('trust proxy', true);

// ============================================================================
// REQUEST LOGGER - MUST BE FIRST MIDDLEWARE (runs for ALL requests)
// ============================================================================
app.use((req: Request, res: Response, next: NextFunction) => {
  // Use process.stdout.write to ensure immediate output (no buffering)
  const timestamp = new Date().toISOString();
  process.stdout.write(`\n[${timestamp}] ⚡ INCOMING REQUEST: ${req.method} ${req.path}\n`);
  process.stdout.write(`[${timestamp}] 📍 Original URL: ${req.originalUrl}\n`);
  process.stdout.write(`[${timestamp}] 🔗 Query: ${JSON.stringify(req.query)}\n`);
  process.stdout.write(`[${timestamp}] 📦 Params: ${JSON.stringify(req.params)}\n`);
  process.stdout.write(`[${timestamp}] 📋 Headers: X-GitHub-Event=${req.headers['x-github-event'] || 'none'}\n`);
  next();
});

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
  process.stdout.write(`\n🧪 [TEST] Test endpoint called - logging works!\n`);
  res.status(200).json({ message: 'Logging test successful', timestamp: new Date().toISOString() });
});

// Workspace-specific webhook routes: /api/:workspace_name/github/event
// This must be registered BEFORE the general /api route to ensure proper matching
// This allows each workspace to have its own dedicated GitHub webhook endpoint
process.stdout.write(`\n📝 [STARTUP] Registering workspace webhook route: /api/:workspace_name/github\n`);
app.use('/api/:workspace_name/github', (req, res, next) => {
  process.stdout.write(`\n✅ [ROUTE MATCH] Workspace webhook route matched!\n`);
  process.stdout.write(`   Method: ${req.method}\n`);
  process.stdout.write(`   Path: ${req.path}\n`);
  process.stdout.write(`   Params: ${JSON.stringify(req.params)}\n`);
  workspaceWebhookRoutes(req, res, next);
});

// API routes (must be before UI catch-all)
process.stdout.write(`\n📝 [STARTUP] Registering general API route: /api\n`);
app.use('/api', (req, res, next) => {
  process.stdout.write(`\n⚠️ [ROUTE MATCH] General /api route matched (this should NOT happen for workspace webhooks!)\n`);
  process.stdout.write(`   Method: ${req.method}\n`);
  process.stdout.write(`   Path: ${req.path}\n`);
  apiRoutes(req, res, next);
});

// Simple test route to verify routing works
app.get('/test-simple', (req: Request, res: Response) => {
  logger.info('✅ Test route called!');
  res.send('Test route working!');
});

// ============================================================================
// UI Static File Serving
// ============================================================================

const frontendBuildPath = join(process.cwd(), 'frontend', 'dist');
logger.info(`🔍 Checking frontend at: ${frontendBuildPath}`);
logger.info(`🔍 Frontend exists: ${existsSync(frontendBuildPath)}`);

if (existsSync(frontendBuildPath)) {
  logger.info(`✅ Frontend build found at ${frontendBuildPath}`);
  
  // Serve static assets
  app.use('/assets', express.static(join(frontendBuildPath, 'assets')));
  
  // Serve index.html for all non-API/webhook GET requests (SPA routing)
  // This MUST be the last route registered to catch all remaining GET requests
  app.get('*', (req: Request, res: Response) => {
    logger.info(`[UI ROUTE] Called for: ${req.method} ${req.path}`);
    
    // Skip API, webhook, and health routes
    if (
      req.path.startsWith('/api') ||
      isWebhookPath(req.path) ||
      req.path === '/health'
    ) {
      logger.info(`[UI ROUTE] Skipping: ${req.path}`);
      // Don't handle - let 404 handler deal with it
      return;
    }
    
    logger.info(`[UI ROUTE] Serving index.html for: ${req.path}`);
    
    const indexPath = join(frontendBuildPath, 'index.html');
    
    if (!existsSync(indexPath)) {
      logger.error(`[UI ROUTE] index.html not found at ${indexPath}`);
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
      logger.info(`[UI ROUTE] ✅ Successfully served UI for: ${req.path}`);
    } catch (error: any) {
      logger.error(`[UI ROUTE] Error reading file:`, error.message);
      if (!res.headersSent && !res.writableEnded) {
        res.status(500).send('Error loading application');
      }
    }
  });
} else {
  logger.warn(`⚠️  Frontend build not found at ${frontendBuildPath}`);
  logger.warn(`   Run 'npm run build:ui' to build the UI`);
  logger.warn(`   Serving API only - UI will not be available`);
  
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
  
  process.stdout.write(`\n❌ [404 HANDLER] Request not handled by any route!\n`);
  process.stdout.write(`   Method: ${req.method}\n`);
  process.stdout.write(`   Path: ${req.path}\n`);
  process.stdout.write(`   Original URL: ${req.originalUrl}\n`);
  process.stdout.write(`   Route matched: ${req.route ? 'YES' : 'NO'}\n`);
  process.stdout.write(`   Response sent: ${res.headersSent}\n`);
  res.status(404).json({ error: 'Not found', path: req.path });
});

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  logger.error('Server Error:', err);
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
      // Force immediate output
      process.stdout.write(`\n`);
      process.stdout.write(`═══════════════════════════════════════════════════════════\n`);
      process.stdout.write(`🚀 SERVER STARTED - DEBUG LOGGING ACTIVE\n`);
      process.stdout.write(`═══════════════════════════════════════════════════════════\n`);
      logger.info(`🚀 OpenCode Bridge Server Active`);
      logger.info(`📂 Original Workspace: ${config.workspacePath}`);
      logger.info(`📸 Snapshots Directory: ${config.snapshotsDir}`);
      logger.info(`💾 Sessions file: ${config.sessionsFile}`);
      logger.info(`\n🌐 Server running on http://localhost:${config.port}`);
      logger.info(`   📱 UI: http://localhost:${config.port}/`);
      logger.info(`   🔌 API: http://localhost:${config.port}/api`);
      logger.info(`   📡 Webhook: http://localhost:${config.port}/github/event`);
      logger.info(`   📡 Workspace Webhook: http://localhost:${config.port}/api/{workspace_name}/github/event`);
      logger.info(`   ❤️  Health: http://localhost:${config.port}/health`);
      process.stdout.write(`\n✅ ALL REQUESTS WILL BE LOGGED - Watch for incoming requests!\n`);
      process.stdout.write(`═══════════════════════════════════════════════════════════\n`);
      logger.info(`\n✅ Workspace snapshots will be created to protect original repo`);

      // Ensure snapshots directory exists
      try {
        const { promises: fs } = await import('fs');
        await fs.mkdir(config.snapshotsDir, { recursive: true });
        logger.info(`✅ Snapshots directory ready: ${config.snapshotsDir}`);
      } catch (e) {
        logger.error(`❌ Error creating snapshots directory: ${e}`);
      }

      // Initialize sessions file
      await sessionManager.initialize();

      resolve();
    });
  });
}

export default app;
