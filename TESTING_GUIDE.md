# Testing Guide

This document provides a comprehensive guide to the test suite for the OpenCode GitHub Bridge backend.

## Overview

The test suite includes:
- **Unit Tests**: Test individual components in isolation
- **Integration Tests**: Test complete request/response cycles
- **System Tests**: Test end-to-end workflows

For a concise test plan (unit tests for activities, integration for planning + CLI, regression for webhook), see **[docs/TEST_PLAN.md](docs/TEST_PLAN.md)**.

## Test Structure

```
src/
├── api/
│   ├── __tests__/
│   │   ├── integration/          # Integration tests
│   │   │   ├── api-routes.integration.test.ts
│   │   │   ├── webhook.integration.test.ts
│   │   │   └── system.integration.test.ts
│   │   ├── routes/               # Route unit tests
│   │   │   ├── auth.routes.test.ts
│   │   │   ├── project.routes.test.ts
│   │   │   ├── agent.routes.test.ts
│   │   │   ├── workflow.routes.test.ts
│   │   │   ├── webhook.routes.test.ts
│   │   │   ├── settings.routes.test.ts
│   │   │   └── test-utils.ts
│   │   ├── setup.ts              # Test setup
│   │   └── README.md
│   └── routes/                   # Route implementations
└── middleware/
    └── __tests__/                # Middleware tests
        ├── auth.middleware.test.ts
        └── security.middleware.test.ts
```

## Running Tests

### All Tests
```bash
npm test
```

### Specific Test File
```bash
npm test auth.routes.test.ts
```

### With Coverage
```bash
npm test -- --coverage
```

### Watch Mode
```bash
npm test -- --watch
```

### Integration Tests Only
```bash
npm test -- integration
```

### Unit Tests Only
```bash
npm test -- routes
```

## Test Coverage

### Routes Tested

#### Authentication Routes (`/api/auth`)
- ✅ POST `/login` - User login
- ✅ POST `/logout` - User logout
- ✅ POST `/refresh` - Token refresh
- ✅ GET `/me` - Get current user
- ✅ PUT `/me` - Update current user

#### Project Routes (`/api/projects`)
- ✅ GET `/` - List all projects
- ✅ GET `/:id` - Get project by ID
- ✅ GET `/workspace/:workspacePath` - Get project by workspace
- ✅ POST `/` - Create new project
- ✅ DELETE `/:id` - Delete project

#### Agent Routes (`/api/agents`)
- ✅ GET `/` - List all agents
- ✅ GET `/:id` - Get agent by ID
- ✅ POST `/:id/stop` - Stop agent
- ✅ GET `/metrics/summary` - Get agent metrics

#### Workflow Routes (`/api/workflows`)
- ✅ GET `/` - List all workflows
- ✅ GET `/:workflowId` - Get workflow by ID
- ✅ GET `/:workflowId/status` - Get workflow status
- ✅ POST `/:workflowId/terminate` - Terminate workflow
- ✅ GET `/metrics/summary` - Get workflow metrics

#### Settings Routes (`/api/settings`)
- ✅ GET `/` - Get application settings
- ✅ PUT `/` - Update settings
- ✅ GET `/health` - Get system health

#### Webhook Routes (`/github/event`, `/event/github`)
- ✅ POST `/` - Handle GitHub webhook events
  - Ping events
  - Issue events (opened, labeled)
  - Pull request events
  - Issue comment events
  - PR review events

### Middleware Tested
- ✅ Authentication middleware
- ✅ Security middleware (CORS, sanitization, rate limiting)
- ✅ Webhook signature verification

## Writing Tests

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
import express from 'express';
import apiRoutes from '../../routes/index.js';

describe('API Integration', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api', apiRoutes);
  });

  it('should handle complete workflow', async () => {
    // Test full workflow
    const response = await request(app)
      .get('/api/endpoint')
      .expect(200);
  });
});
```

## Mocking Strategy

### Services
Services are mocked to avoid database dependencies:
```typescript
vi.mock('../../../services/my.service', () => ({
  myService: {
    method: vi.fn(),
  },
}));
```

### Middleware
Middleware is mocked for isolated route testing:
```typescript
vi.mock('../../../middleware/auth.middleware', async () => {
  const actual = await vi.importActual('../../../middleware/auth.middleware');
  return {
    ...actual,
    authenticate: (req, res, next) => {
      req.userId = 'test-user-id';
      next();
    },
  };
});
```

### External Dependencies
External dependencies (Temporal, GitHub) are mocked:
```typescript
vi.mock('../../../temporal/client', () => ({
  createTemporalClient: vi.fn(),
}));
```

## Test Utilities

The `test-utils.ts` file provides helper functions:
- `createMockRequest()` - Create mock Express request
- `createMockResponse()` - Create mock Express response
- `createMockNext()` - Create mock next function
- `createAuthenticatedRequest()` - Create authenticated request

## Environment Variables

Tests use a test environment. Set these for integration tests:
- `GITHUB_WEBHOOK_SECRET`: Test webhook secret (default: 'test-webhook-secret')
- `NODE_ENV`: Set to 'test' for test-specific behavior

## Continuous Integration

Tests run automatically in CI/CD pipeline:
- All unit tests must pass
- Integration tests run in isolated environment
- Coverage reports are generated
- Minimum coverage threshold: 80%

## Best Practices

1. **Isolation**: Each test should be independent
2. **Mocking**: Mock external dependencies
3. **Cleanup**: Clear mocks between tests
4. **Naming**: Use descriptive test names
5. **Structure**: Follow AAA pattern (Arrange, Act, Assert)
6. **Coverage**: Aim for high coverage of critical paths

## Troubleshooting

### Tests Failing
1. Check that all mocks are properly set up
2. Verify environment variables are set
3. Ensure test database is clean
4. Check for timing issues (use `waitFor` if needed)

### Coverage Issues
1. Run with `--coverage` flag
2. Check coverage report in `coverage/` directory
3. Add tests for uncovered code paths

### Import Errors
1. Ensure all dependencies are installed
2. Check import paths match actual file structure
3. Verify TypeScript configuration

## Manual test: backlog smart-add (single session across clarification rounds)

To confirm that multiple clarification rounds use a **single Cursor agent session** (via `resumeSessionId`):

**Prerequisites:** Cursor agent CLI available (`agent` in PATH or configured path), project initialized with `npm run init`, and a workspace that has a GitHub project linked.

**Steps:**

1. Run smart-add with a **vague idea** so the AI asks for clarification (e.g. "add feature" or "improve something"):
   ```bash
   npm run cli -- backlog smart-add --workspace /path/to/your/workspace --idea "add feature"
   ```
2. When the AI asks a clarifying question, answer it (e.g. "Add a dark mode toggle to the settings page").
3. If it asks again, answer again (up to 3 rounds).

**Success criteria (single session):**

- **First round:** Console shows `✅ Found session_id in stream: <id>` (from `cursor-agent.service.ts`).
- **Second (and later) round:** When the agent is spawned again, the process args include `--resume <session_id>` (you can confirm by logging or by seeing one continuous “session” in Cursor instead of a new chat per round).

So: one `session_id` found on first response, then the same session resumed via `--resume` on subsequent rounds.

## Manual test: backlog smart-add with clear idea (regression, no clarification)

To confirm that **smart-add still works when no clarification is needed** (single round, no `resumeSessionId` used):

**Prerequisites:** Same as above (Cursor agent CLI, project initialized, workspace linked).

**Steps:**

1. Run smart-add with a **clear, specific idea** so the AI goes straight to FINAL_SUMMARY (e.g. a concrete feature with context):
   ```bash
   npm run cli -- backlog smart-add --workspace /path/to/your/workspace --idea "Add a dark mode toggle to the settings page that persists in localStorage"
   ```
2. The AI should **not** ask for clarification; it should output FINAL_SUMMARY (Type, Title, Description, etc.) and then prompt to confirm adding the issue.

**Success criteria (no regression):**

- No clarification prompt: you are **not** asked "Your answer:" for a clarifying question.
- One agent run only: one AI response, then task fields (title, description, labels, etc.) are parsed and the flow continues to create/add the backlog item (or confirm before adding).
- No errors from the new session/resume logic: `resumeSessionId` stays `undefined` for this path; behavior is unchanged from before the session-resume feature.

## Additional Resources

- [Vitest Documentation](https://vitest.dev/)
- [Supertest Documentation](https://github.com/visionmedia/supertest)
- [Express Testing Guide](https://expressjs.com/en/guide/testing.html)
