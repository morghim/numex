/**
 * Structured Logging Service
 * Winston-based logging with rotation, context propagation, and centralized aggregation support
 */

import winston from 'winston';
import { join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import { hostname } from 'os';

// Log levels configuration
const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  verbose: 4,
  debug: 5,
  silly: 6,
};

// Get log directory from environment or use default
const logDir = process.env.LOG_DIR || (process.env.DOCKER_CONTAINER ? '/app/logs' : join(process.cwd(), 'logs'));

// Ensure log directory exists
if (!existsSync(logDir)) {
  mkdirSync(logDir, { recursive: true });
}

// Context storage for request-scoped logging
const contextStore = new Map<string, Record<string, any>>();

/**
 * Set context for the current execution context (e.g., request ID, user ID)
 */
export function setLogContext(contextId: string, context: Record<string, any>): void {
  contextStore.set(contextId, context);
}

/**
 * Get context for the current execution context
 */
export function getLogContext(contextId: string): Record<string, any> | undefined {
  return contextStore.get(contextId);
}

/**
 * Clear context for the current execution context
 */
export function clearLogContext(contextId: string): void {
  contextStore.delete(contextId);
}

/**
 * Structured log format with context injection
 */
const structuredFormat = winston.format((info) => {
  // Add execution context if available
  const contextId = (info as any).contextId;
  if (contextId) {
    const context = contextStore.get(contextId);
    if (context) {
      info.context = context;
    }
  }

  // Add environment metadata
  info.environment = process.env.NODE_ENV || 'development';
  info.service = process.env.SERVICE_NAME || 'api-server';
  info.hostname = process.env.HOSTNAME || hostname();

  // Add trace ID if available (for distributed tracing)
  if (process.env.TRACE_ID) {
    info.traceId = process.env.TRACE_ID;
  }

  return info;
})();

// JSON format for structured logging (production)
const jsonFormat = winston.format.combine(
  structuredFormat,
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

// Console format for development (human-readable)
const consoleFormat = winston.format.combine(
  structuredFormat,
  winston.format.colorize({ all: true }),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.printf(({ timestamp, level, message, context, ...meta }) => {
    let msg = `${timestamp} [${level}]: ${message}`;
    
    // Add context if available
    if (context && Object.keys(context).length > 0) {
      msg += ` | Context: ${JSON.stringify(context)}`;
    }
    
    // Add other metadata (excluding internal fields)
    const filteredMeta = Object.fromEntries(
      Object.entries(meta).filter(([key]) => 
        !['service', 'environment', 'hostname', 'traceId', 'contextId'].includes(key)
      )
    );
    
    if (Object.keys(filteredMeta).length > 0) {
      msg += ` | ${JSON.stringify(filteredMeta)}`;
    }
    
    return msg;
  })
);

// Create transports array
const transports: winston.transport[] = [];

// File transport with rotation (daily rotation)
const maxSize = parseInt(process.env.LOG_MAX_SIZE || '10485760', 10); // Default 10MB
const maxFiles = parseInt(process.env.LOG_MAX_FILES || '14', 10); // Default 14 days

// Combined log (all levels)
transports.push(
  new winston.transports.File({
    filename: join(logDir, 'combined.log'),
    maxsize: maxSize,
    maxFiles: maxFiles,
    format: jsonFormat,
    tailable: true,
  })
);

// Error log (errors only)
transports.push(
  new winston.transports.File({
    filename: join(logDir, 'error.log'),
    level: 'error',
    maxsize: maxSize,
    maxFiles: maxFiles,
    format: jsonFormat,
    tailable: true,
  })
);

// Access log (HTTP requests)
transports.push(
  new winston.transports.File({
    filename: join(logDir, 'access.log'),
    level: 'http',
    maxsize: maxSize,
    maxFiles: maxFiles,
    format: jsonFormat,
    tailable: true,
  })
);

// Application log (info and above, excluding HTTP)
transports.push(
  new winston.transports.File({
    filename: join(logDir, 'app.log'),
    level: 'info',
    maxsize: maxSize,
    maxFiles: maxFiles,
    format: jsonFormat,
    tailable: true,
  })
);

// Console transport (development or when LOG_CONSOLE=true)
if (process.env.NODE_ENV !== 'production' || process.env.LOG_CONSOLE === 'true') {
  transports.push(
    new winston.transports.Console({
      format: consoleFormat,
      stderrLevels: ['error'],
    })
  );
}

// Create logger instance
export const logger = winston.createLogger({
  levels: LOG_LEVELS,
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  format: jsonFormat,
  defaultMeta: { 
    service: process.env.SERVICE_NAME || 'api-server',
    environment: process.env.NODE_ENV || 'development',
  },
  transports,
  // Handle exceptions and rejections
  exceptionHandlers: [
    new winston.transports.File({ 
      filename: join(logDir, 'exceptions.log'),
      format: jsonFormat,
    }),
  ],
  rejectionHandlers: [
    new winston.transports.File({ 
      filename: join(logDir, 'rejections.log'),
      format: jsonFormat,
    }),
  ],
});

/**
 * Create a child logger with additional context
 */
export function createChildLogger(context: Record<string, any>) {
  return logger.child(context);
}

/**
 * Log with context ID for request-scoped logging
 */
export function logWithContext(
  level: 'error' | 'warn' | 'info' | 'http' | 'verbose' | 'debug' | 'silly',
  contextId: string,
  message: string,
  ...args: any[]
): void {
  logger[level](message, { contextId, ...args });
}

// Export convenience methods with context support
export const log = {
  error: (message: string, ...args: any[]) => logger.error(message, ...args),
  warn: (message: string, ...args: any[]) => logger.warn(message, ...args),
  info: (message: string, ...args: any[]) => logger.info(message, ...args),
  http: (message: string, ...args: any[]) => logger.http(message, ...args),
  verbose: (message: string, ...args: any[]) => logger.verbose(message, ...args),
  debug: (message: string, ...args: any[]) => logger.debug(message, ...args),
  silly: (message: string, ...args: any[]) => logger.silly(message, ...args),
  // Context-aware logging
  withContext: (contextId: string) => ({
    error: (message: string, ...args: any[]) => logWithContext('error', contextId, message, ...args),
    warn: (message: string, ...args: any[]) => logWithContext('warn', contextId, message, ...args),
    info: (message: string, ...args: any[]) => logWithContext('info', contextId, message, ...args),
    http: (message: string, ...args: any[]) => logWithContext('http', contextId, message, ...args),
    verbose: (message: string, ...args: any[]) => logWithContext('verbose', contextId, message, ...args),
    debug: (message: string, ...args: any[]) => logWithContext('debug', contextId, message, ...args),
    silly: (message: string, ...args: any[]) => logWithContext('silly', contextId, message, ...args),
  }),
};

// Initialize aggregation if configured
if (process.env.LOG_AGGREGATION_ENABLED === 'true') {
  import('./log-aggregation.js').then(({ initializeAggregation }) => {
    initializeAggregation();
  }).catch((error) => {
    logger.warn('Failed to initialize log aggregation', { error: error.message });
  });
}

export default logger;
