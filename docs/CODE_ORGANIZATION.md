# Code Organization / تنظيم الكود

This document describes the modular code organization and the design
principles applied during the `refactor/modular-architecture` effort.

## Directory Layout / هيكل المجلدات

```
numrh-development-platform/
├── src/                        # TypeScript source (ESM)
│   ├── config/                 # Configuration & startup validation
│   ├── container.ts            # Dependency-injection container
│   ├── server.ts               # Unified Express server
│   ├── webhook.ts              # Entry-point script
│   │
│   ├── server/                 # Server factory (createServer)
│   ├── webhook/                # Modular webhook processing
│   │   ├── handlers/           # Per-event handlers
│   │   │   └── commands/       # Per-command handlers (/plan, /review, …)
│   │   ├── utils/              # Webhook helpers
│   │   └── webhook.types.ts    # Typed GitHub payloads
│   │
│   ├── api/                    # REST API
│   │   ├── routes/             # Express route modules
│   │   ├── middleware/         # Auth, error handler
│   │   └── schemas/            # Zod validation schemas
│   │
│   ├── services/               # Business-logic singletons
│   │   └── interfaces/         # Service contracts
│   ├── database/               # Data access
│   │   ├── repositories/       # Repository pattern
│   │   │   ├── base/           # BaseRepository, types, UnitOfWork
│   │   │   ├── interfaces/     # IRepository, ITaskRepository, …
│   │   │   └── specifications/ # Query specifications
│   │   └── migrations/         # SQL migration files
│   │
│   ├── temporal/               # Temporal workflows & activities
│   ├── cli/                    # CLI commands (Commander.js)
│   ├── middleware/             # Global Express middleware
│   ├── utils/                  # Shared utilities
│   │   ├── errors.ts           # Error-handling helpers
│   │   ├── logger.ts           # Winston structured logger
│   │   └── shell.ts            # Shell command utilities
│   └── types/                  # Shared TypeScript types
│
├── frontend/                   # React UI (Vite)
├── scripts/                    # Utility / dev scripts
│   ├── dev/                    # Development helpers
│   ├── docker/                 # Docker management
│   ├── maintenance/            # Maintenance scripts
│   └── setup/                  # Initial setup
├── docs/                       # Documentation
│   └── archive/                # Historical / superseded docs
├── .github/workflows/          # CI/CD (GitHub Actions)
└── services/                   # Systemd service files
```

## Key Principles / المبادئ الأساسية

### 1. Single Responsibility

Each file has one job:

| File | Responsibility |
|------|----------------|
| `container.ts` | Wires dependencies |
| `server.factory.ts` | Builds Express apps |
| `mention-command.handler.ts` | Dispatches `/` commands |
| `plan.command.ts` | Handles `/plan` command |
| `validate.ts` | Validates config at startup |

### 2. Dependency Injection

Services are accessed through the DI container, not via direct imports
of singletons:

```typescript
// ✅ Good — uses container
import { container } from '../container.js';
await container.github.postComment(repo, issueNum, body);

// ❌ Avoid — tight coupling to singleton
import { githubService } from '../services/github.js';
```

### 3. Structured Logging

All runtime code uses the Winston logger. `console.*` is reserved for
CLI user-facing output only.

```typescript
import { logger } from '../utils/logger.js';

logger.info('Processing webhook', { repo, action });
logger.error('Failed to create PR', { error: toErrorMessage(err) });
```

### 4. Type Safety

- GitHub webhook payloads use typed interfaces (`GitHubIssue`,
  `GitHubComment`, `GitHubPullRequest`) instead of `any`
- Repository layer uses `Record<string, unknown>` for row mapping
- Catch blocks use `unknown` with `toErrorMessage()` from `utils/errors.ts`

### 5. Fail-Fast Config

`assertConfigValid()` runs before the server binds its port:

```typescript
// src/server.ts
export async function startServer(): Promise<void> {
  assertConfigValid();  // Throws with clear message on bad config
  // …
}
```

## Import Conventions / اتفاقيات الاستيراد

```typescript
// Use .js extensions (ESM)
import { config } from '../config/index.js';
import { container } from '../container.js';
import { toErrorMessage } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

// Type-only imports
import type { GitHubIssue } from '../webhook/webhook.types.js';
```

## Testing Conventions / اتفاقيات الاختبار

- Test files live alongside source in `__tests__/` directories
- Use `vi.mock()` to mock the container or individual services
- Use `supertest` for HTTP route tests

```typescript
// Example: mocking the DI container
vi.mock('../container.js', () => ({
  container: {
    github: { postComment: vi.fn() },
    commandRunService: { startRun: vi.fn(), completeRun: vi.fn() },
  },
}));
```

## Migration From Old Structure / الانتقال من الهيكل القديم

| Old | New | Status |
|-----|-----|--------|
| `src/webhook-server.ts` (monolithic) | `src/webhook/` (modular) | ✅ Removed |
| `src/services/agent.ts` (shim) | `src/services/agent-process.service.ts` | ✅ Removed |
| `console.log` everywhere | `logger.*` from Winston | ✅ Migrated |
| Direct singleton imports | DI container | ✅ Migrated |
| `catch (e: any)` | `catch (e: unknown)` + `toErrorMessage()` | 🔄 In progress |
| No config validation | `assertConfigValid()` at startup | ✅ Added |
| CI with `continue-on-error` | Strict CI (lint + tests must pass) | ✅ Updated |

---

*Last updated: February 2026*
