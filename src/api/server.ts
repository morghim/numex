/**
 * API Server
 * Express server for management UI API
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';
import { securityHeaders, apiRateLimit, configureCORS, sanitizeInput } from '../middleware/security.middleware.js';
import { errorHandler } from './middleware/error-handler.middleware.js';
import apiRoutes from './routes/index.js';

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

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Input sanitization
app.use(sanitizeInput);

// Rate limiting
app.use('/api', apiRateLimit);

// API routes
app.use('/api', apiRoutes);

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler (must be last)
app.use(errorHandler);

/**
 * Start API server
 */
export function startAPIServer(): void {
  const port = config.apiPort || 3001;

  app.listen(port, () => {
    console.log(`✅ API Server running on http://localhost:${port}`);
    console.log(`   Health check: http://localhost:${port}/health`);
  });
}

export default app;
