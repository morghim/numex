# Backend Service: Where It’s Used & Dependencies

## 0. Webhook vs API vs “Backend” — quick diff

| Term | Meaning in this repo |
|------|----------------------|
| **Backend** | The Node/Express application code (as opposed to frontend). **Not** a separate running service. Both “webhook” and “api” are backend processes. In Dockerfiles, “backend-builder” is just the build stage that compiles this app. |
| **Webhook (service)** | One **process** / Docker service. Runs the **unified server**: API routes **and** GitHub webhook routes on **one port (8081)**. Entry: `src/webhook.ts` → `src/server.ts`. Receives GitHub events and can also serve `/api` and `/health` if you hit it directly. |
| **API (service)** | Another **process** / Docker service. Runs the **API-only** server: only REST API + workspace webhooks, **no** `/github/event` or `/event/github**, on **port 3001**. Entry: `src/api/index.ts` → `src/api/server.ts`. Used when you want to scale or separate API traffic from webhook traffic. |

**Behind nginx (production):**

- `/health` and `/api/*` → **api** service (3001)
- `/github/event` and `/event/github` → **webhook** service (8081)

So: **one backend codebase**, **two entry points** (unified vs API-only), **two optional services** in Docker (webhook + api). “Backend” is the app; “webhook” and “api” are how you run it.

---

## 1. Where the backend is used

There are **two** backend entry points:

### 1.1 Unified server (API + webhooks) — main one

| What        | Detail |
|------------|--------|
| **Entry**  | `src/webhook.ts` → imports `startServer()` from `src/server.js` |
| **App**    | `src/server.ts` — one Express app: API routes + webhook routes + health |

**Used by:**

| Context        | How it’s run |
|----------------|--------------|
| **npm**        | `npm run start` → `tsx src/webhook.ts` |
| **npm**        | `npm run webhook` / `npm run webhook:dev` → `tsx src/webhook.ts` |
| **Script**     | `START_PRODUCTION.sh` → `tsx src/webhook.ts` |
| **Script**     | `stop-services.sh` → stops process matching `tsx src/webhook.ts` |
| **Docker**     | `docker-compose.prod.yml` service **webhook** — image from `Dockerfile` → `node dist/src/webhook.js` (port **8081**) |

**Serves:**

- `GET/POST /api/*` — API (auth, projects, agents, workflows, etc.)
- `POST /github/event`, `POST /event/github` — GitHub webhooks
- `GET /api/:workspace_name/github/*` — workspace webhooks
- `GET /health` — health check
- `GET *` (other paths) — simple “Numex API” HTML (no UI)

---

### 1.2 API-only server (optional / Docker)

| What        | Detail |
|------------|--------|
| **Entry**  | `src/api/index.ts` → imports `startAPIServer()` from `src/api/server.js` |
| **App**    | `src/api/server.ts` — Express app with API + workspace webhooks only (no top-level `/github/event`) |

**Used by:**

| Context   | How it’s run |
|-----------|---------------|
| **npm**   | No script in `package.json`; can be run manually: `tsx src/api/index.ts` |
| **Docker**| `docker-compose.prod.yml` service **api** — image from `Dockerfile.api` → `node dist/src/api/index.js` (port **3001**) |

**Serves:**

- `GET/POST /api/*` and `/api/:workspace_name/github/*`
- `GET /health`
- No `/github/event` or `/event/github` (those live on the webhook service).

---

### 1.3 Shared factory

Both apps are created via **`src/server/server.factory.ts`** (`createServer`, `applyRateLimiting`, `applyErrorHandling`, `applyHealthCheck`) so middleware and config stay in one place.

---

## 2. Dependencies

### 2.1 NPM (production) — from `package.json`

| Category        | Packages |
|-----------------|----------|
| **HTTP / server** | `express`, `cookie-parser`, `helmet`, `express-rate-limit`, `express-validator` |
| **GitHub**      | `@actions/core`, `@actions/github`, `@octokit/graphql`, `@octokit/rest`, `@octokit/webhooks-types` |
| **OpenCode / AI** | `@opencode-ai/sdk` |
| **Temporal**    | `@temporalio/activity`, `@temporalio/client`, `@temporalio/worker`, `@temporalio/workflow` |
| **MCP**         | `@modelcontextprotocol/sdk` |
| **DB / storage**| `better-sqlite3`, `sqlite-vec` |
| **Auth / crypto** | `bcryptjs` |
| **Images / SVG**| `@resvg/resvg-js`, `@svgdotjs/svg.js`, `sharp` |
| **Embeddings / RAG** | `chroma-js`, `fastembed` |
| **Utilities**   | `commander`, `dotenv`, `date-fns`, `eventemitter2`, `fs-extra`, `glob`, `inquirer`, `js-tiktoken`, `node-fetch`, `p-retry`, `winston`, `zod`, `archiver`, `bottleneck` |
| **TypeScript**  | `typescript` (runtime build uses compiled JS) |
| **Runtime**     | `tsx` (used for running TS entry points in dev/scripts) |

### 2.2 NPM (dev only)

| Category   | Packages |
|-----------|----------|
| **Testing** | `vitest`, `@vitest/coverage-v8`, `@vitest/ui`, `supertest`, `@temporalio/testing` |
| **Types** | `@types/archiver`, `@types/bcryptjs`, `@types/better-sqlite3`, `@types/chroma-js`, `@types/cookie-parser`, `@types/express`, `@types/fs-extra`, `@types/inquirer`, `@types/node`, `@types/supertest` |
| **Lint**  | `eslint`, `@eslint/js`, `typescript-eslint` |

### 2.3 Internal modules (unified server — `src/server.ts`)

- `./config/index.js` — config (port, paths, etc.)
- `./config/validate.js` — `assertConfigValid()`
- `./server/server.factory.js` — `createServer`, `applyRateLimiting`, `applyErrorHandling`, `applyHealthCheck`
- `./api/routes/index.js` — API router
- `./api/routes/webhook.routes.js` — GitHub webhook handler
- `./api/routes/workspace-webhook.routes.js` — workspace webhooks
- `./services/session-manager.js` — session handling
- `./services/prompt-template.service.js` — `registerDefaultTemplates()`
- `./utils/logger.js` — logger

The API-only server (`src/api/server.ts`) uses the same factory, config, and logger, plus `api/routes`, `workspace-webhook.routes`, and API middleware (rate limit, error handler, request logger).

---

## 3. Quick reference

| Question              | Answer |
|-----------------------|--------|
| How do I run the main backend locally? | `npm run start` or `npm run webhook` (runs `src/webhook.ts` → unified server on port from config, default 8081). |
| How do I run API-only locally?         | `tsx src/api/index.ts` (port 3001 by default). |
| What does Docker “webhook” service run? | `node dist/src/webhook.js` (unified server). |
| What does Docker “api” service run?    | `node dist/src/api/index.js` (API-only server). |
| Where is the Express app created?      | `src/server/server.factory.ts` → `createServer()`. |
