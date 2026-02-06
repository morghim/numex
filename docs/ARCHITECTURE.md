# Architecture Documentation / توثيق البنية المعمارية

## System Architecture / بنية النظام

### High-Level Overview / نظرة عامة عالية المستوى

```
┌─────────────────────────────────────────────────────────┐
│                    GitHub                                │
│    ┌────────────┐  ┌────────────┐  ┌──────────────┐   │
│    │  Webhooks  │  │  Projects  │  │  Issues/PRs  │   │
│    └─────┬──────┘  └─────┬──────┘  └──────┬───────┘   │
└──────────┼───────────────┼─────────────────┼───────────┘
           │               │                 │
           ▼               ▼                 ▼
┌─────────────────────────────────────────────────────────┐
│              OpenCode GitHub Bridge                      │
│                                                          │
│  ┌──────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │   CLI    │  │  Webhook API │  │  Temporal Workers │  │
│  │  Layer   │  │  (Express)   │  │  (Workflows)     │  │
│  └────┬─────┘  └──────┬───────┘  └────────┬─────────┘  │
│       │               │                    │             │
│       ▼               ▼                    ▼             │
│  ┌──────────────────────────────────────────────────┐   │
│  │         DI Container (src/container.ts)           │   │
│  │  Wires all services as lazy singletons            │   │
│  └──────────────────────┬───────────────────────────┘   │
│                         │                                │
│  ┌──────────────────────▼───────────────────────────┐   │
│  │             Services Layer                        │   │
│  │  GitHub · Task · Agent · Sync · PR Review ·       │   │
│  │  Knowledge Base · Error Tracking · Session · …    │   │
│  └──────────────────────┬───────────────────────────┘   │
│                         │                                │
│  ┌──────────────────────▼───────────────────────────┐   │
│  │           Repository Layer                        │   │
│  │  BaseRepository · Specifications · UnitOfWork     │   │
│  │  Project · Agent · Task · Session · KB · Todo     │   │
│  └──────────────────────┬───────────────────────────┘   │
│                         │                                │
│  ┌──────────────────────▼───────────────────────────┐   │
│  │          Database Layer (SQLite)                   │   │
│  │  Per-project databases in .opencode/              │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│              Agent System (Cursor CLI)                   │
│  Backend · Frontend · QA · DevOps · Orchestrator        │
│  ↕ Knowledge Base (shared context)                      │
└─────────────────────────────────────────────────────────┘
```

---

## Directory Structure / هيكل المجلدات

```
src/
├── config/                     # Configuration & validation
│   ├── index.ts                #   Centralized env-var config object
│   └── validate.ts             #   Startup config validation (fail-fast)
├── container.ts                # DI container — wires all services
├── server.ts                   # Unified Express server (API + Webhooks + UI)
├── webhook.ts                  # Entry-point script
├── index.ts                    # Public API re-exports
│
├── server/                     # Server factory
│   └── server.factory.ts       #   createServer(), error handling, rate limiting
│
├── webhook/                    # Webhook processing (modular)
│   ├── index.ts                #   Barrel exports
│   ├── webhook.types.ts        #   GitHubIssue, GitHubComment, etc.
│   ├── handlers/
│   │   ├── mention-command.handler.ts   # Command dispatcher
│   │   ├── pull-request.handler.ts      # PR events
│   │   ├── workflow.handler.ts          # Workflow triggers
│   │   ├── commands/                    # Individual /plan, /review, etc.
│   │   │   ├── types.ts
│   │   │   ├── plan.command.ts
│   │   │   ├── review.command.ts
│   │   │   └── …
│   │   └── index.ts
│   └── utils/
│       ├── webhook.helpers.ts
│       └── activity-wrappers.ts
│
├── api/                        # REST API layer
│   ├── routes/                 #   Express route modules
│   ├── middleware/              #   Auth, error handler
│   └── schemas/                #   Zod validation schemas
│
├── services/                   # Business logic (singletons)
│   ├── github.ts               #   GitHub CLI interactions
│   ├── github-cli.service.ts   #   gh CLI wrapper
│   ├── session-manager.ts      #   Session storage
│   ├── task.service.ts         #   Task lifecycle
│   ├── pr-reviewer.ts          #   PR review
│   ├── error-tracking.service.ts
│   ├── interfaces/             #   Service contracts (IGitHubService, etc.)
│   └── …
│
├── database/                   # Data access
│   ├── db.ts                   #   Database manager
│   ├── migration-manager.ts    #   Schema migrations
│   ├── migrations/             #   SQL migration files
│   └── repositories/
│       ├── base/               #   BaseRepository, types, UnitOfWork
│       ├── interfaces/         #   IRepository, ITaskRepository, etc.
│       ├── specifications/     #   ISpecification, TodoSpecifications
│       └── *.repository.ts     #   Concrete repositories
│
├── temporal/                   # Workflow orchestration
│   ├── activities/             #   Side-effect functions
│   └── workflows/              #   Deterministic orchestration
│
├── cli/                        # CLI commands
│   ├── commands/               #   Commander.js command modules
│   └── utils/                  #   Output formatting, prompts
│
├── middleware/                 # Express middleware
│   ├── auth.middleware.ts
│   └── security.middleware.ts
│
├── utils/                      # Shared utilities
│   ├── errors.ts               #   toErrorMessage(), execErrorDetails()
│   ├── logger.ts               #   Winston structured logger
│   ├── shell.ts                #   execCommand(), escapeShell()
│   └── …
│
└── types/                      # Shared TypeScript types
```

---

## Key Design Decisions / قرارات التصميم الرئيسية

### 1. Dependency Injection Container

**File:** `src/container.ts`

All services are wired through a central `ServiceContainer` that exposes
lazy-loaded singletons. Any module that needs a service imports it from the
container rather than reaching for global singletons directly.

```typescript
import { container } from './container.js';

// Use any service via the container
const pr = await container.github.getExistingPR(repo, issueNum);
```

**Benefits:**
- Single place to see all runtime dependencies
- Easy to mock in tests (`vi.mock('../container.js', …)`)
- No hidden coupling between modules

### 2. Modular Webhook Handlers

**Before (monolithic):** A single 800-line `webhook-server.ts` handled all
GitHub events, parsed commands, and dispatched work.

**After (modular):** `src/webhook/` directory with:
- **Type-safe payloads** — `GitHubIssue`, `GitHubComment`, `GitHubPullRequest`
  replace raw `any` objects
- **Command dispatcher** — `mention-command.handler.ts` parses `/plan`,
  `/review`, etc. and delegates to focused command files
- **Handler per event** — `pull-request.handler.ts`, `workflow.handler.ts`

### 3. Structured Logging

**Before:** `console.log/error/warn` scattered throughout.

**After:** Winston logger (`src/utils/logger.ts`) used everywhere in runtime
code. `console.*` is preserved only in CLI commands (for user-facing output)
and the top-level `webhook.ts` entry-point error handler.

### 4. Config Validation

**File:** `src/config/validate.ts`

`assertConfigValid()` is called on server startup before binding the port.
It checks for:
- Valid port numbers
- Required secrets (`TOKEN`, `GITHUB_WEBHOOK_SECRET`)
- Workspace path existence

Operators see clear error messages instead of cryptic runtime failures.

### 5. Shared Error Utilities

**File:** `src/utils/errors.ts`

Provides `toErrorMessage(err: unknown)`, `toError(val: unknown)`, and
`execErrorDetails(err: unknown)` — enabling catch blocks to use `unknown`
instead of `any` while keeping error extraction concise.

### 6. Server Factory

**File:** `src/server/server.factory.ts`

`createServer()` builds an Express app with consistent middleware:
- CORS, body parsing, request logging
- Security headers
- Health check (`/health`)
- Rate limiting (configurable)
- Error handling (404, 500 with dev/prod messages)

Both the unified server and any future standalone API servers share this
factory, ensuring consistent behavior.

---

## Design Patterns / أنماط التصميم

| Pattern | Where | Why |
|---------|-------|-----|
| **Repository** | `src/database/repositories/` | Separates data access from business logic |
| **Specification** | `specifications/ISpecification.ts` | Composable query predicates |
| **Service Layer** | `src/services/` | Encapsulates business rules |
| **DI Container** | `src/container.ts` | Loose coupling, testability |
| **Factory** | `src/server/server.factory.ts` | Consistent server creation |
| **Workflow** (Temporal) | `src/temporal/workflows/` | Reliable, retryable orchestration |
| **Command** | `src/webhook/handlers/commands/` | Isolated command logic |

---

## Data Flow / تدفق البيانات

### Webhook → Agent → PR

```
GitHub sends webhook
    ↓
Express route (webhook.routes.ts)
    ↓
Webhook handler (mention-command.handler.ts)
    ↓
Command dispatcher → /plan, /review, /implement, etc.
    ↓
Temporal workflow started
    ↓
Activity spawns agent (Cursor CLI)
    ↓
Agent works in isolated workspace snapshot
    ↓
Results → Knowledge Base
    ↓
Draft PR created / updated
    ↓
Comment posted back to GitHub issue
```

---

## Security Architecture / بنية الأمان

| Layer | Mechanism |
|-------|-----------|
| **Webhook verification** | HMAC SHA-256 signature validation |
| **Workspace isolation** | Each task gets its own snapshot |
| **Project isolation** | Separate SQLite databases |
| **Input validation** | Zod schemas on API routes |
| **SQL injection** | Prepared statements via BaseRepository |
| **Config secrets** | Startup validation warns on missing secrets |
| **Rate limiting** | Express middleware on API routes |

---

## Testing Strategy / استراتيجية الاختبار

| Level | Framework | Location |
|-------|-----------|----------|
| **Unit tests** | Vitest | `src/**/__tests__/*.test.ts` |
| **Integration tests** | Vitest + supertest | `src/api/__tests__/integration/` |
| **CI** | GitHub Actions | `.github/workflows/ci.yml` |

**CI pipeline:** TypeScript check → ESLint (errors fail) → Vitest → Build → Docker

---

## Scalability Notes / ملاحظات التوسع

| Component | Current | Future Path |
|-----------|---------|-------------|
| **Database** | SQLite per project | PostgreSQL, connection pooling |
| **Workers** | Single Temporal worker | Multiple workers, load balancing |
| **Agents** | Sequential per issue | Agent pool, parallel execution |
| **Deployment** | Single server + Docker | Kubernetes, auto-scaling |

---

*Last updated: February 2026 — post modular-architecture refactoring*
