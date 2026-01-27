# Structured Logging System / نظام السجلات المنظمة

## Overview / نظرة عامة

This document describes the comprehensive structured logging system implemented for the platform. The system provides log levels, rotation, context propagation, and support for centralized log aggregation.

## Features / المميزات

### ✅ Implemented Features

1. **Structured Logging** - JSON-formatted logs with metadata
2. **Log Levels** - error, warn, info, http, verbose, debug, silly
3. **Log Rotation** - Automatic file rotation with configurable size and retention
4. **Context Propagation** - Request-scoped logging with context IDs
5. **Centralized Aggregation** - Support for Loki, Elasticsearch, and CloudWatch
6. **Request Logging Middleware** - Automatic HTTP request/response logging

## Configuration / الإعدادات

### Environment Variables

Add these to your `.env` file:

```bash
# Logging Configuration
LOG_LEVEL=info                    # Log level: error, warn, info, http, verbose, debug, silly
LOG_DIR=./logs                    # Log directory (default: ./logs or /app/logs in Docker)
LOG_MAX_SIZE=10485760             # Max file size in bytes (default: 10MB)
LOG_MAX_FILES=14                  # Number of files to keep (default: 14)
LOG_CONSOLE=false                 # Enable console logging in production

# Centralized Log Aggregation
LOG_AGGREGATION_ENABLED=false     # Enable aggregation: true/false
LOG_AGGREGATION_TYPE=none         # Type: loki, elasticsearch, cloudwatch, none
LOG_AGGREGATION_ENDPOINT=         # Aggregation endpoint URL
SERVICE_NAME=api-server           # Service name for labeling
```

### Log Files

The logger creates the following files in the log directory:

- `combined.log` - All logs (all levels)
- `error.log` - Error logs only
- `access.log` - HTTP request/response logs
- `app.log` - Application logs (info and above, excluding HTTP)
- `exceptions.log` - Uncaught exceptions
- `rejections.log` - Unhandled promise rejections

## Usage / الاستخدام

### Basic Logging

```typescript
import { logger, log } from './utils/logger.js';

// Using the logger directly
logger.info('Application started', { port: 8081 });
logger.error('Error occurred', { error: error.message, stack: error.stack });

// Using convenience methods
log.info('User logged in', { userId: '123' });
log.error('Database connection failed', { error: error.message });
log.warn('Rate limit approaching', { remaining: 10 });
log.debug('Processing request', { requestId: 'req-456' });
```

### Context-Aware Logging

```typescript
import { setLogContext, clearLogContext, log } from './utils/logger.js';

// Set context for a request
const requestId = 'req-123';
setLogContext(requestId, {
  userId: 'user-456',
  workspaceId: 'ws-789',
});

// Log with context
log.withContext(requestId).info('Processing task', { taskId: 'task-001' });

// Clear context when done
clearLogContext(requestId);
```

### Request Logging Middleware

The request logger middleware is automatically applied to all Express routes. It:

- Generates a unique request ID for each request
- Logs incoming requests with method, path, query, params, IP, user agent
- Logs completed requests with status code, duration, content length
- Adds request ID to response headers (`X-Request-ID`)
- Provides context for all logs within the request lifecycle

### Child Loggers

Create child loggers with additional context:

```typescript
import { createChildLogger } from './utils/logger.js';

const componentLogger = createChildLogger({ component: 'payment-service' });
componentLogger.info('Processing payment', { amount: 100 });
```

## Centralized Aggregation / التجميع المركزي

### Loki

```bash
LOG_AGGREGATION_ENABLED=true
LOG_AGGREGATION_TYPE=loki
LOG_AGGREGATION_ENDPOINT=http://loki:3100
LOG_AGGREGATION_LABELS={"team":"platform","component":"api"}
```

**Note:** Install `winston-loki` package:
```bash
npm install winston-loki
```

### Elasticsearch

```bash
LOG_AGGREGATION_ENABLED=true
LOG_AGGREGATION_TYPE=elasticsearch
LOG_AGGREGATION_ENDPOINT=http://elasticsearch:9200
LOG_AGGREGATION_INDEX=logs-api-server
LOG_AGGREGATION_USERNAME=elastic
LOG_AGGREGATION_PASSWORD=password
```

**Note:** Install `winston-elasticsearch` package:
```bash
npm install winston-elasticsearch
```

### CloudWatch

```bash
LOG_AGGREGATION_ENABLED=true
LOG_AGGREGATION_TYPE=cloudwatch
LOG_AGGREGATION_STREAM=api-server
LOG_AGGREGATION_GROUP=api-server
LOG_AGGREGATION_REGION=us-east-1
AWS_ACCESS_KEY_ID=your-key
AWS_SECRET_ACCESS_KEY=your-secret
```

**Note:** Install `winston-cloudwatch` package:
```bash
npm install winston-cloudwatch
```

## Migration Guide / دليل الترحيل

### Replacing console.log

Replace `console.log` calls with structured logging:

**Before:**
```typescript
console.log('User logged in:', userId);
console.error('Error:', error);
```

**After:**
```typescript
import { log } from './utils/logger.js';

log.info('User logged in', { userId });
log.error('Error occurred', { error: error.message, stack: error.stack });
```

### Replacing process.stdout.write

Replace `process.stdout.write` with structured logging:

**Before:**
```typescript
process.stdout.write(`\n[${timestamp}] Request: ${req.method} ${req.path}\n`);
```

**After:**
```typescript
import { logger } from './utils/logger.js';

logger.info('Request received', { 
  method: req.method, 
  path: req.path,
  requestId: (req as any).requestId 
});
```

## Best Practices / أفضل الممارسات

1. **Use appropriate log levels:**
   - `error` - Errors that require immediate attention
   - `warn` - Warnings that may indicate issues
   - `info` - General informational messages
   - `http` - HTTP requests/responses
   - `debug` - Debug information (development only)
   - `verbose` - Verbose debugging
   - `silly` - Very detailed debugging

2. **Include context in logs:**
   ```typescript
   log.info('Processing order', {
     orderId: order.id,
     userId: user.id,
     amount: order.total,
   });
   ```

3. **Use request context for request-scoped operations:**
   ```typescript
   const requestId = (req as any).requestId;
   log.withContext(requestId).info('Processing request');
   ```

4. **Log errors with stack traces:**
   ```typescript
   log.error('Operation failed', {
     error: error.message,
     stack: error.stack,
     context: { userId, orderId },
   });
   ```

5. **Avoid logging sensitive information:**
   - Don't log passwords, tokens, or API keys
   - Don't log full request bodies with sensitive data
   - Use log levels appropriately (debug for sensitive info)

## Testing / الاختبار

Run the logger tests:

```bash
npm test -- logger.test.ts
```

## Troubleshooting / استكشاف الأخطاء

### Logs not appearing

1. Check `LOG_LEVEL` - logs below the configured level won't appear
2. Check `LOG_DIR` - ensure the directory exists and is writable
3. Check file permissions - ensure the process can write to the log directory

### Aggregation not working

1. Verify `LOG_AGGREGATION_ENABLED=true`
2. Check that the required package is installed (winston-loki, winston-elasticsearch, or winston-cloudwatch)
3. Verify endpoint URL and credentials
4. Check network connectivity to the aggregation service

### High log volume

1. Adjust `LOG_LEVEL` to reduce verbosity
2. Reduce `LOG_MAX_FILES` to keep fewer log files
3. Implement log sampling for high-volume operations
4. Use appropriate log levels (avoid debug/verbose in production)

## Related Files / الملفات ذات الصلة

- `src/utils/logger.ts` - Main logger implementation
- `src/utils/log-aggregation.ts` - Aggregation support
- `src/api/middleware/request-logger.middleware.ts` - Request logging middleware
- `src/server.ts` - Server with structured logging
