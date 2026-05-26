# API Tests

This directory contains comprehensive unit and integration tests for the backend API routes and webhook handlers.

## Test Structure

```
__tests__/
├── integration/          # Integration tests
│   ├── api-routes.integration.test.ts
│   ├── webhook.integration.test.ts
│   └── system.integration.test.ts
└── routes/              # Unit tests for routes
    ├── auth.routes.test.ts
    ├── project.routes.test.ts
    ├── agent.routes.test.ts
    ├── workflow.routes.test.ts
    ├── webhook.routes.test.ts
    ├── settings.routes.test.ts
    └── test-utils.ts
```

## Running Tests

### Run all tests
```bash
npm test
```

### Run specific test file
```bash
npm test auth.routes.test.ts
```

### Run with coverage
```bash
npm test -- --coverage
```

### Run in watch mode
```bash
npm test -- --watch
```

### Run integration tests only
```bash
npm test -- integration
```

### Run unit tests only
```bash
npm test -- routes
```

## Test Categories

### Unit Tests
- **Route Handlers**: Test individual route handlers in isolation
- **Middleware**: Test authentication, security, and other middleware
- **Webhook Handlers**: Test webhook signature verification and event handling

### Integration Tests
- **API Routes**: Test full request/response cycles through Express app
- **Webhook Routes**: Test webhook handling with signature verification
- **System Workflows**: Test complete end-to-end workflows

## Test Coverage

Tests cover:
- ✅ Authentication routes (login, logout, refresh, user management)
- ✅ Project management routes (create, list, get, delete)
- ✅ Agent monitoring routes (list, get, metrics, stop)
- ✅ Workflow routes (list, get, status, terminate, metrics)
- ✅ Settings routes (get, update, health)
- ✅ Webhook routes (ping, issues, pull_request, issue_comment)
- ✅ Error handling and edge cases
- ✅ Security (signature verification, authentication, authorization)
- ✅ CORS and security headers

## Writing New Tests

### Unit Test Example
```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import myRoutes from '../my.routes.js';

describe('My Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/my', myRoutes);
    vi.clearAllMocks();
  });

  it('should handle GET request', async () => {
    const response = await request(app)
      .get('/api/my/endpoint')
      .expect(200);

    expect(response.body).toHaveProperty('data');
  });
});
```

### Integration Test Example
```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { startServer } from '../../../server.js';

describe('System Integration', () => {
  let app: express.Application;

  beforeEach(async () => {
    app = await startServer();
  });

  it('should handle complete workflow', async () => {
    // Test full workflow
  });
});
```

## Mocking

Tests use Vitest's mocking capabilities:
- Services are mocked to avoid database dependencies
- Middleware is mocked for isolated route testing
- External dependencies (Temporal, GitHub) are mocked

## Environment Variables

Tests use a test environment. Set these for integration tests:
- `GITHUB_WEBHOOK_SECRET`: Test webhook secret
- `NODE_ENV`: Set to 'test' for test-specific behavior

## Continuous Integration

Tests run automatically in CI/CD pipeline:
- All unit tests must pass
- Integration tests run in isolated environment
- Coverage reports are generated
