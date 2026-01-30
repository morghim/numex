/**
 * Logger Service
 * Winston-based file logging for API server
 */

import winston from 'winston';
import { join } from 'path';
import { existsSync, mkdirSync } from 'fs';

// Get log directory from environment or use default
const logDir = process.env.LOG_DIR || (process.env.DOCKER_CONTAINER ? '/app/logs' : join(process.cwd(), 'logs'));

// Ensure log directory exists
if (!existsSync(logDir)) {
  mkdirSync(logDir, { recursive: true });
}

// Define log format
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

// Console format for development
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let msg = `${timestamp} [${level}]: ${message}`;
    if (Object.keys(meta).length > 0) {
      msg += ` ${JSON.stringify(meta)}`;
    }
    return msg;
  })
);

// Create logger instance
export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: logFormat,
  defaultMeta: { service: 'api-server' },
  transports: [
    // Write all logs to combined.log
    new winston.transports.File({
      filename: join(logDir, 'combined.log'),
      maxsize: 10485760, // 10MB
      maxFiles: 5,
      tailable: true,
    }),
    // Write errors to error.log
    new winston.transports.File({
      filename: join(logDir, 'error.log'),
      level: 'error',
      maxsize: 10485760, // 10MB
      maxFiles: 5,
      tailable: true,
    }),
    // Write requests to access.log
    new winston.transports.File({
      filename: join(logDir, 'access.log'),
      level: 'http',
      maxsize: 10485760, // 10MB
      maxFiles: 5,
      tailable: true,
    }),
  ],
});

// Add console transport in development
if (process.env.NODE_ENV !== 'production') {
  logger.add(
    new winston.transports.Console({
      format: consoleFormat,
    })
  );
}

// Webhook logger: writes to webhook.log for webhook-server console output
const webhookLogPath = process.env.LOG_FILE || join(logDir, 'webhook.log');
export const webhookLogger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: logFormat,
  defaultMeta: { service: 'webhook-server' },
  transports: [
    new winston.transports.File({
      filename: webhookLogPath,
      maxsize: 10485760,
      maxFiles: 5,
      tailable: true,
    }),
  ],
});

/** Format console arguments for Winston (Errors, objects, primitives). */
function formatArgsForWebhook(args: unknown[]): string {
  return args
    .map((value) => {
      if (value instanceof Error) {
        return `${value.message} ${value.stack ?? ''}`.trim();
      }
      if (typeof value === 'object' && value !== null) {
        try {
          return JSON.stringify(value);
        } catch {
          return String(value);
        }
      }
      return String(value);
    })
    .join(' ');
}

/**
 * Patch global console so that log/info/warn/error also go to the central
 * webhook logger (webhook.log). Used by webhook-server so all console.*
 * output is captured in one place without changing existing console.* calls.
 */
export function patchConsoleForWebhook(): void {
  const original = {
    log: console.log.bind(console),
    info: console.info.bind(console),
    warn: console.warn.bind(console),
    error: console.error.bind(console),
  };
  console.log = (...args: unknown[]) => {
    webhookLogger.info(formatArgsForWebhook(args));
    original.log(...args);
  };
  console.info = (...args: unknown[]) => {
    webhookLogger.info(formatArgsForWebhook(args));
    original.info(...args);
  };
  console.warn = (...args: unknown[]) => {
    webhookLogger.warn(formatArgsForWebhook(args));
    original.warn(...args);
  };
  console.error = (...args: unknown[]) => {
    webhookLogger.error(formatArgsForWebhook(args));
    original.error(...args);
  };
}

// Export convenience methods
export const log = {
  error: (message: string, ...args: any[]) => logger.error(message, ...args),
  warn: (message: string, ...args: any[]) => logger.warn(message, ...args),
  info: (message: string, ...args: any[]) => logger.info(message, ...args),
  http: (message: string, ...args: any[]) => logger.http(message, ...args),
  verbose: (message: string, ...args: any[]) => logger.verbose(message, ...args),
  debug: (message: string, ...args: any[]) => logger.debug(message, ...args),
  silly: (message: string, ...args: any[]) => logger.silly(message, ...args),
};

export default logger;
