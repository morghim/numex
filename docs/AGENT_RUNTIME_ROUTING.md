# Agent Runtime Routing
# توجيه وقت تشغيل الوكيل

Dynamically selects which AI coding agent CLI runs each workflow stage — **Cursor** or **opencode** — with support for a local **Qwen3-Coder-Next** model (via `Dockerfile.llm`), **OpenRouter**, and **Zen API** as cloud providers.

يختار ديناميكياً أي واجهة سطر أوامر لوكيل الذكاء الاصطناعي تُشغَّل لكل مرحلة من مراحل سير العمل.

---

## Table of Contents / الفهرس

1. [How It Works](#how-it-works)
2. [Architecture](#architecture)
3. [Feature Compatibility](#feature-compatibility)
4. [Stage → Runtime Defaults](#stage--runtime-defaults)
5. [Environment Variables](#environment-variables)
6. [Model Options](#model-options)
7. [Local LLM Server (Dockerfile.llm)](#local-llm-server-dockerfilellm)
8. [OpenRouter Cloud Fallback](#openrouter-cloud-fallback)
9. [Zen API Provider](#zen-api-provider)
10. [Adding a Custom Provider](#adding-a-custom-provider)
11. [Docker Compose](#docker-compose)
12. [Quick Switch Cheatsheet](#quick-switch-cheatsheet)
13. [Production Deployment](#production-deployment)
14. [Testing](#testing)
15. [Troubleshooting](#troubleshooting)

---

## How It Works

Every agent execution in the Temporal workflow goes through a single entry point:

```
getAgentResponseActivity(prompt, workspace, { modelStage: 'coding' })
         ↓
  AgentRuntimeRouter.spawnAgentAndCollectResponse()
         ↓
  resolveRuntime(stage)   ← reads env vars
         ↓
  CursorAgentService      or      OpencodeAgentService
  (--workspace, --resume)         (--cwd, --session)
         ↓                               ↓
   Cursor Cloud                  local llama-server  OR  OpenRouter API  OR  Zen API
```

No workflow code changed — the router is a transparent drop-in.

---

## Architecture

```
agentCoordinationWorkflow
        │
        ▼
agent.activities.ts  ──────► AgentRuntimeRouter
                                    │
                    ┌───────────────┴──────────────────┐
                    ▼                                  ▼
           CursorAgentService              OpencodeAgentService
           (review, planValidation)        (triage, planning, coding)
                    │                                  │
                    ▼                                  │
            Cursor Cloud                    ┌──────────┴──────────┐
          (Claude Sonnet/Opus)              ▼                     ▼
                                   Dockerfile.llm          OpenRouter API
                                  (Qwen3-Coder-Next        (qwen/qwen3-coder)
                                   llama-server, :8080)
```

### Key Files

| File | Role |
|---|---|
| `src/services/agent-runtime-router.service.ts` | Runtime selection logic (`resolveRuntime`) |
| `src/services/opencode-agent.service.ts` | opencode CLI wrapper |
| `src/services/cursor-agent.service.ts` | Cursor CLI wrapper (unchanged) |
| `src/temporal/activities/agent.activities.ts` | Routes through `agentRuntimeRouter` |
| `src/config/index.ts` | New config keys from env vars |
| `Dockerfile.llm` | llama-server image for Qwen3-Coder-Next |
| `opencode.json` | opencode provider config (local + openrouter + zen + custom) |

---

## Feature Compatibility

All platform features work identically regardless of which runtime is selected. The table below shows how each feature is supported.

| Feature | Cursor | opencode | Notes |
|---|---|---|---|
| **Rules & Skills** (learned context) | ✅ | ✅ | Injected into the prompt **before** reaching the agent — runtime-agnostic |
| **Knowledge Base (KB)** | ✅ | ✅ | Same prompt injection mechanism |
| **MCP Todo Server** | ✅ | ✅ | `enhancePromptWithMCPTodo()` runs in both services |
| **GitHub MCP tools** | ✅ | ✅ | Configured in `opencode.json` → `mcp.github`; uses `GITHUB_TOKEN` env var |
| **Subagents** | ✅ | ✅ | `subagentConfigs` forwarded through router; `buildPromptWithSubagents()` runs in both services |
| **Session ID tracking** | ✅ | ✅ | Extracted from stream JSON in both services |
| **PR review tool detection** | ✅ | ✅ | Detects `pull_request_review_write` in stream in both services |
| **`returnToolCallInfo`** | ✅ | ✅ | Returns `AgentResponse` object with `mcpToolCalls`, `prReviewToolCalled`, `totalToolCalls` |
| **Custom env vars** | ✅ | ✅ | `customEnv` merged into process env in both services |
| **Timeout** | ✅ | ✅ | Configurable `timeout` option (default 5 min) |
| **Model override** | ✅ | ✅ | `--model` flag passed in both services |
| **Local Qwen3-Coder-Next** | ❌ | ✅ | opencode reads `OPENAI_BASE_URL` from `LOCAL_MODEL_BASE_URL` |
| **OpenRouter** | ❌ | ✅ | opencode reads `OPENROUTER_API_KEY` natively |
| **OpenCode (opencode.ai)** | ❌ | ✅ | opencode reads `OPENCODE_API_KEY` from env (OpenCode Zen models: `opencode/gpt-5.2-codex`, etc.) |
| **Zen API** (api.zen.ai) | ❌ | ✅ | Configured in `opencode.json` → `provider.zen`; uses `ZEN_API_KEY` env var |
| **`--approve-mcps --force`** | ✅ | N/A | opencode manages MCP approval internally — not needed |

### How Rules and Skills Reach the Agent

Rules and skills are injected into the prompt text by `enhancePromptWithLearnedContext()` (called in the workflow) **before** `getAgentResponseActivity` is called. The agent service — whether Cursor or opencode — receives a single enhanced prompt string. No agent-specific integration is required.

```
Workflow
  └─ enhancePromptWithLearnedContext(basePrompt)   ← rules + skills + KB injected here
       └─ getAgentResponseActivity(enhancedPrompt)
            └─ AgentRuntimeRouter
                 ├─ CursorAgentService   (receives enhanced prompt)
                 └─ OpencodeAgentService (receives same enhanced prompt)
```

### How GitHub MCP works with opencode

`opencode.json` declares GitHub and Todo MCP servers:

```json
"mcp": {
  "github": {
    "type": "remote",
    "url": "https://api.githubcopilot.com/mcp/",
    "headers": { "Authorization": "Bearer ${GITHUB_TOKEN}" }
  },
  "todo": {
    "type": "local",
    "command": "npx",
    "args": ["-y", "task-list-mcp@latest"]
  }
}
```

opencode reads `opencode.json` from the project root and auto-connects to these servers. No `--approve-mcps` flag is needed — opencode handles MCP approval internally.

---

## Stage → Runtime Defaults

When `AGENT_RUNTIME=auto` (the default):

| Stage | Default Runtime | Why |
|---|---|---|
| `triage` | opencode | Fast, cheap, local-model friendly |
| `planning` | opencode | Long context, local-model friendly |
| `coding` | **opencode** | Qwen3-Coder-Next excels here |
| `review` | cursor | Better GitHub MCP tool-calling |
| `planValidation` | cursor | Needs GitHub MCP tools |

Override any stage individually — see [Environment Variables](#environment-variables).

---

## Environment Variables

Add these to your `.env` file:

```bash
# ── Agent Runtime Routing ─────────────────────────────────────────────────────

# Global runtime: cursor | opencode | auto
# auto = opencode for triage/planning/coding, cursor for review/planValidation
AGENT_RUNTIME=auto

# Per-stage overrides (leave empty to use AGENT_RUNTIME as default)
AGENT_RUNTIME_TRIAGE=
AGENT_RUNTIME_PLANNING=
AGENT_RUNTIME_CODING=
AGENT_RUNTIME_REVIEW=
AGENT_RUNTIME_PLAN_VALIDATION=

# opencode binary path (pre-installed in Dockerfile.cursur)
OPENCODE_CMD=/usr/local/bin/opencode

# ── Local LLM Server ──────────────────────────────────────────────────────────

# URL of the llama-server OpenAI-compatible endpoint
# Docker Compose internal: http://llm:8080/v1
# Remote server:           http://192.168.1.100:8080/v1
# Leave empty to disable local model
LOCAL_MODEL_BASE_URL=

# ── OpenRouter ────────────────────────────────────────────────────────────────

OPENROUTER_API_KEY=

# ── OpenCode (opencode.ai) ───────────────────────────────────────────────────
# For MODEL=opencode/... (e.g. opencode/gpt-5.2-codex). Get key at: https://opencode.ai/auth
OPENCODE_API_KEY=

# ── Zen API (api.zen.ai) ───────────────────────────────────────────────────────
# OpenAI-compatible gateway proxying Anthropic, OpenAI, Google, and more.
# Get a key at: https://zen.ai
ZEN_API_KEY=

# ── Model Selection ───────────────────────────────────────────────────────────

# Local Qwen3-Coder-Next (requires Dockerfile.llm + LOCAL_MODEL_BASE_URL):
#   MODEL=local/Qwen3-Coder-Next
# OpenRouter cloud Qwen3 Coder:
#   MODEL=openrouter/qwen/qwen3-coder
# OpenCode (opencode.ai) — e.g. GPT 5.2 Codex:
#   MODEL=opencode/gpt-5.2-codex
# Zen API — Claude 3.5 Sonnet:
#   MODEL=zen/claude-3-5-sonnet-20241022
# Zen API — Claude 3.7 Sonnet:
#   MODEL=zen/claude-3-7-sonnet-20250219
# Zen API — GPT-4o:
#   MODEL=zen/gpt-4o
# Zen API — Gemini 2.0 Flash:
#   MODEL=zen/gemini-2.0-flash
# Cursor default (Claude Sonnet):
MODEL=anthropic/claude-3-5-sonnet-20241022
```

### Precedence Order

```
AGENT_RUNTIME_<STAGE>  >  AGENT_RUNTIME  >  auto defaults
```

Example: `AGENT_RUNTIME=cursor` + `AGENT_RUNTIME_CODING=opencode` →
- coding → opencode
- all other stages → cursor

---

## Model Options

### Option 1 — Cursor (default, no extra setup)

```bash
MODEL=anthropic/claude-3-5-sonnet-20241022
AGENT_RUNTIME=cursor   # or auto (cursor handles review/planValidation by default)
```

Requires: `CURSOR_API_KEY`

---

### Option 2 — OpenRouter cloud Qwen3-Coder

```bash
MODEL=openrouter/qwen/qwen3-coder
AGENT_RUNTIME=opencode
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxxxxxx
```

Get your key at **https://openrouter.ai/keys**

No extra infrastructure needed — opencode calls the OpenRouter API directly.

---

### Option 3 — Zen API

```bash
MODEL=zen/claude-3-5-sonnet-20241022   # or any zen/ model
AGENT_RUNTIME=opencode
ZEN_API_KEY=your_zen_key_here
```

Get your key at **https://zen.ai**

No extra infrastructure needed — opencode connects to the Zen API endpoint directly.
Available models: `zen/claude-3-5-sonnet-20241022`, `zen/claude-3-7-sonnet-20250219`,
`zen/gpt-4o`, `zen/gpt-4o-mini`, `zen/gemini-2.0-flash`

---

### Option 4 — Local Qwen3-Coder-Next (Dockerfile.llm)

```bash
MODEL=local/Qwen3-Coder-Next
AGENT_RUNTIME=auto                        # opencode picks up coding/planning/triage
LOCAL_MODEL_BASE_URL=http://llm:8080/v1   # Docker Compose internal name
```

Requires running the `llm` Docker Compose service — see below.

---

## Local LLM Server (Dockerfile.llm)

### What It Is

`Dockerfile.llm` builds a container that:
- Compiles `llama-server` from [llama.cpp](https://github.com/ggerganov/llama.cpp)
- Downloads **Qwen3-Coder-Next-Q4_K_M** (~48 GB) from HuggingFace at build time
- Serves an **OpenAI-compatible HTTP API** on port 8080
- opencode connects via `OPENAI_BASE_URL` env var = `LOCAL_MODEL_BASE_URL`

### Hardware Requirements

| Mode | Minimum RAM | Recommended |
|---|---|---|
| CPU-only (`N_GPU_LAYERS=0`) | 64 GB RAM | 96 GB RAM |
| Partial GPU | 32 GB RAM + 16 GB VRAM | 48 GB RAM + 40 GB VRAM |
| Full GPU (`N_GPU_LAYERS=99`) | 48 GB VRAM | A100 80 GB / H100 |

### Build Options

**Default (model downloaded into image):**
```bash
docker build -f Dockerfile.llm -t numex-llm .
```

**Skip download (supply model at runtime via volume):**
```bash
docker build --build-arg DOWNLOAD_MODEL=false -f Dockerfile.llm -t numex-llm .

docker run --rm -p 8080:8080 \
  -v /your/models/Qwen3-Coder-Next-Q4_K_M:/models/Qwen3-Coder-Next-Q4_K_M:ro \
  numex-llm
```

### Runtime Tuning

| Env Var | Default | Description |
|---|---|---|
| `N_GPU_LAYERS` | `0` | GPU layers to offload. Set `99` for full GPU |
| `CTX_SIZE` | `40960` | Context window in tokens (40K) |
| `N_PARALLEL` | `1` | Concurrent requests |
| `LLAMA_PORT` | `8080` | HTTP port |

### Smoke Test

Once the container is running:

```bash
./scripts/testing/test-llm-server.sh http://localhost:8080
```

Expected output:
```
=== LLM Server Smoke Test ===
    Target: http://localhost:8080

1. Health check (http://localhost:8080/health)
  PASS: Health endpoint returned JSON with 'status' field
2. Models list (http://localhost:8080/v1/models)
  PASS: Models endpoint returned data array
3. Chat completions (http://localhost:8080/v1/chat/completions)
  PASS: Chat completions returned choices array
  PASS: Response content: 'READY'
4. Streaming chat completions (stream=true)
  PASS: Streaming returned SSE data lines

=== Results: 4 passed, 0 failed ===
```

---

## OpenRouter Cloud Fallback

No extra infrastructure. Just set:

```bash
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxxxxxx
MODEL=openrouter/qwen/qwen3-coder
AGENT_RUNTIME=opencode
```

opencode reads `OPENROUTER_API_KEY` natively. The `opencode.json` file already
declares the `openrouter` provider with the `qwen/qwen3-coder` model.

### Available OpenRouter Qwen models

| Model ID | Context | Notes |
|---|---|---|
| `openrouter/qwen/qwen3-coder` | 256K | Recommended — best agentic coding |
| `openrouter/qwen/qwen2.5-coder-32b-instruct` | 32K | Smaller, cheaper |

---

## OpenCode (opencode.ai / OpenCode Zen)

**OpenCode’s own cloud** (opencode.ai) provides models under the `opencode` provider (e.g. `opencode/gpt-5.2-codex`, `opencode/qwen3-coder`). This is **not** the same as Zen API (api.zen.ai). Authentication is via **`OPENCODE_API_KEY`** (the opencode CLI reads this env var; see `opencode auth list` in the container).

### Setup

```bash
# .env — get your key at https://opencode.ai/auth (OpenCode Zen console)
OPENCODE_API_KEY=your_opencode_key_here
MODEL=opencode/gpt-5.2-codex
AGENT_RUNTIME=opencode
```

### Verify in container

```bash
# Pass the key and list auth; "OpenCode Zen" should show OPENCODE_API_KEY
docker compose -f docker-compose.prod.yml run --rm --no-deps -e OPENCODE_API_KEY=your_key temporal-worker opencode auth list
```

### Available models (examples)

| Model ID | Notes |
|---|---|
| `opencode/gpt-5.2-codex` | GPT 5.2 Codex (recommended for coding) |
| `opencode/gpt-5.1-codex` | GPT 5.1 Codex |
| `opencode/qwen3-coder` | Qwen3 Coder 480B |
| `opencode/claude-sonnet-4-5` | Claude Sonnet 4.5 |
| `opencode/big-pickle` | Free tier model |

No `opencode.json` provider block is required — the opencode CLI has the `opencode` provider built-in; it uses `OPENCODE_API_KEY` from the environment. Ensure `OPENCODE_API_KEY` is set in the `temporal-worker` service (e.g. in docker-compose and `.env`).

---

## Zen API Provider (api.zen.ai)

Zen (api.zen.ai) is an **OpenAI-compatible API gateway** that proxies requests to Anthropic, OpenAI, Google, and other providers under a single API key and billing account. Use **`ZEN_API_KEY`** for Zen; use **`OPENCODE_API_KEY`** for OpenCode’s own cloud (opencode.ai).

### Setup

```bash
# .env
ZEN_API_KEY=your_zen_key_here
MODEL=zen/claude-3-5-sonnet-20241022
AGENT_RUNTIME=opencode
```

### Available Models

| Model ID | Provider | Context | Notes |
|---|---|---|---|
| `zen/claude-3-5-sonnet-20241022` | Anthropic | 200K | Best for coding + review |
| `zen/claude-3-7-sonnet-20250219` | Anthropic | 200K | Latest Claude, extended thinking |
| `zen/gpt-4o` | OpenAI | 128K | Strong general-purpose |
| `zen/gpt-4o-mini` | OpenAI | 128K | Cheaper, good for triage |
| `zen/gemini-2.0-flash` | Google | 1M | Very long context tasks |

### How it works

The `opencode.json` `provider.zen` block configures Zen as an OpenAI-compatible endpoint:

```json
"zen": {
  "npm": "@ai-sdk/openai-compatible",
  "options": {
    "baseURL": "https://api.zen.ai/v1",
    "apiKey": "${ZEN_API_KEY}"
  }
}
```

opencode reads `ZEN_API_KEY` from the environment and injects it into every request. The `temporal-worker` Docker container receives `ZEN_API_KEY` automatically via the Compose env block.

### Per-stage Zen routing example

Use a cheap model for triage, powerful model for coding:

```bash
AGENT_RUNTIME=opencode
MODEL=zen/gpt-4o-mini              # default for most stages
AGENT_RUNTIME_CODING=opencode
MODEL_CODING=zen/claude-3-7-sonnet-20250219   # upgrade for coding
```

---

## Adding a Custom Provider

Any service that exposes an **OpenAI-compatible REST API** can be added as a provider. The pattern is always the same — add a block to `opencode.json`:

```json
"provider": {
  "my-provider": {
    "npm": "@ai-sdk/openai-compatible",
    "name": "My Provider",
    "options": {
      "baseURL": "https://api.my-provider.com/v1",
      "apiKey": "${MY_PROVIDER_API_KEY}"
    },
    "models": {
      "my-model-id": {
        "name": "My Model (human label)",
        "limit": {
          "context": 128000,
          "output": 8192
        }
      }
    }
  }
}
```

Then:
1. Add `MY_PROVIDER_API_KEY=` to `.env` and `.env.example`
2. Add `- MY_PROVIDER_API_KEY=${MY_PROVIDER_API_KEY:-}` to `temporal-worker` env in both `docker-compose.yml` and `docker-compose.prod.yml`
3. Set `MODEL=my-provider/my-model-id` + `AGENT_RUNTIME=opencode`

### Verify the connection

```bash
curl https://api.my-provider.com/v1/models \
  -H "Authorization: Bearer $MY_PROVIDER_API_KEY"
```

If it returns a JSON models list, the endpoint is compatible and your config will work.

---

## Docker Compose

### Dev (`docker-compose.yml`)

```bash
# Start without local LLM (default)
docker compose up -d

# Start WITH local LLM
docker compose --profile local-llm up -d
```

### Prod (`docker-compose.prod.yml`)

```bash
# First time — run DB migrations
docker compose -f docker-compose.prod.yml up temporal-migrate

# Start without local LLM
docker compose -f docker-compose.prod.yml up -d

# Start WITH local LLM
docker compose -f docker-compose.prod.yml --profile local-llm up -d
```

### LLM service tuning (docker-compose)

In `.env`:

```bash
LLM_GPU_LAYERS=0        # 0 = CPU-only, 99 = full GPU
LLM_CTX_SIZE=40960      # context window tokens
LLM_PARALLEL=1          # concurrent requests
LLM_HOST_PORT=8080      # host port (dev only)
LLM_CPU_LIMIT=8         # CPU cores limit (prod)
LLM_MEM_LIMIT=64G       # memory limit (prod)
```

### GPU support (prod)

Uncomment in `docker-compose.prod.yml` under the `llm` service:

```yaml
deploy:
  resources:
    reservations:
      devices:
        - driver: nvidia
          count: all
          capabilities: [gpu]
```

Requires: [nvidia-container-toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html)

---

## Quick Switch Cheatsheet

| Goal | `.env` settings |
|---|---|
| Cursor only (default) | `MODEL=anthropic/claude-3-5-sonnet-20241022` |
| OpenRouter Qwen3 cloud | `MODEL=openrouter/qwen/qwen3-coder` + `OPENROUTER_API_KEY=sk-or-...` + `AGENT_RUNTIME=opencode` |
| OpenCode (opencode.ai) | `MODEL=opencode/gpt-5.2-codex` (or other opencode/...) + `OPENCODE_API_KEY=...` + `AGENT_RUNTIME=opencode` |
| Zen — Claude 3.5 Sonnet | `MODEL=zen/claude-3-5-sonnet-20241022` + `ZEN_API_KEY=...` + `AGENT_RUNTIME=opencode` |
| Zen — Claude 3.7 Sonnet | `MODEL=zen/claude-3-7-sonnet-20250219` + `ZEN_API_KEY=...` + `AGENT_RUNTIME=opencode` |
| Zen — GPT-4o | `MODEL=zen/gpt-4o` + `ZEN_API_KEY=...` + `AGENT_RUNTIME=opencode` |
| Zen — Gemini 2.0 Flash (1M ctx) | `MODEL=zen/gemini-2.0-flash` + `ZEN_API_KEY=...` + `AGENT_RUNTIME=opencode` |
| Local Qwen3 (llm container) | `MODEL=local/Qwen3-Coder-Next` + `LOCAL_MODEL_BASE_URL=http://llm:8080/v1` + `AGENT_RUNTIME=auto` |
| Force all stages → cursor | `AGENT_RUNTIME=cursor` |
| Force all stages → opencode | `AGENT_RUNTIME=opencode` |
| Coding on opencode, review on cursor | `AGENT_RUNTIME=auto` (default) |
| Coding on cursor, review on opencode | `AGENT_RUNTIME_CODING=cursor` + `AGENT_RUNTIME_REVIEW=opencode` |

---

## Production Deployment

### Minimal `.env` for production

```bash
# Required
POSTGRES_PASSWORD=strong_password_here
GITHUB_TOKEN=ghp_xxxxxxxxxxxxxxxx
GITHUB_WEBHOOK_SECRET=your_webhook_secret
CURSOR_API_KEY=your_cursor_key

# Agent runtime (pick one scenario)
AGENT_RUNTIME=auto
MODEL=anthropic/claude-3-5-sonnet-20241022

# Optional — OpenRouter
# OPENROUTER_API_KEY=sk-or-v1-xxx
# MODEL=openrouter/qwen/qwen3-coder
# AGENT_RUNTIME=opencode

# Optional — Zen API
# ZEN_API_KEY=your_zen_key_here
# MODEL=zen/claude-3-5-sonnet-20241022
# AGENT_RUNTIME=opencode

# Optional — Local LLM
# LOCAL_MODEL_BASE_URL=http://llm:8080/v1
# MODEL=local/Qwen3-Coder-Next
```

### Start commands

```bash
# 1. Migrations (first deploy only)
docker compose -f docker-compose.prod.yml up temporal-migrate

# 2. Start all services
docker compose -f docker-compose.prod.yml up -d

# 3. Verify all healthy
docker compose -f docker-compose.prod.yml ps

# 4. Follow worker logs
docker compose -f docker-compose.prod.yml logs -f temporal-worker

# 5. (optional) Verify LLM server
./scripts/testing/test-llm-server.sh http://localhost:8080
```

### Useful management commands

```bash
# Scale workers
docker compose -f docker-compose.prod.yml up -d --scale temporal-worker=3

# Restart a single service
docker compose -f docker-compose.prod.yml restart temporal-worker

# Check env vars in running worker
docker compose -f docker-compose.prod.yml exec temporal-worker \
  env | grep -E "AGENT_RUNTIME|MODEL|LOCAL_MODEL|OPENROUTER"

# Stop everything
docker compose -f docker-compose.prod.yml down

# Full reset (wipes all data volumes)
docker compose -f docker-compose.prod.yml down -v
```

---

## Testing

### Unit tests (no binaries needed)

```bash
NODE_ENV=development ./node_modules/.bin/vitest run \
  src/services/__tests__/agent-runtime-router.service.test.ts \
  src/services/__tests__/opencode-agent.service.test.ts \
  src/config/__tests__/agent-runtime.config.test.ts
```

### Integration tests (mocked services)

```bash
NODE_ENV=development ./node_modules/.bin/vitest run \
  src/services/__tests__/agent-runtime-integration.test.ts
```

### Full suite

```bash
NODE_ENV=development ./node_modules/.bin/vitest run
# Expected: 2011/2011 passing
```

### LLM server smoke test (requires running container)

```bash
./scripts/testing/test-llm-server.sh http://localhost:8080
```

### Lint + build

```bash
npm run lint
npm run build
```

---

## Troubleshooting

### opencode binary not found

```
opencode binary not found. Checked:
  - /usr/local/bin/opencode
  ...
```

**Fix:** Ensure `Dockerfile.cursur` was rebuilt after adding the `npm install -g opencode-ai` step:

```bash
docker compose build temporal-worker
```

Or set `OPENCODE_CMD` to the correct path in `.env`.

---

### Local model not responding

```
opencode error: connect ECONNREFUSED http://llm:8080/v1
```

**Fix:** Start the `llm` service with the profile flag:

```bash
docker compose --profile local-llm up -d llm
```

Wait for it to be healthy (model load takes 1–3 minutes):

```bash
docker compose logs -f llm
```

---

### Wrong runtime being used

Check which runtime `resolveRuntime` is picking:

```bash
docker compose logs temporal-worker | grep "AgentRuntimeRouter:"
# Output: AgentRuntimeRouter: stage=coding → runtime=opencode
```

Override a specific stage:

```bash
# Force coding to cursor
AGENT_RUNTIME_CODING=cursor docker compose up -d temporal-worker
```

---

### OpenRouter authentication error

```
error: 401 Unauthorized
```

**Fix:** Verify the key is set and exported:

```bash
docker compose exec temporal-worker env | grep OPENROUTER_API_KEY
```

Get a valid key at **https://openrouter.ai/keys**

---

### Model format errors

Model strings must follow `provider/model-id` format:

| Correct | Incorrect |
|---|---|
| `openrouter/qwen/qwen3-coder` | `qwen3-coder` |
| `local/Qwen3-Coder-Next` | `Qwen3-Coder-Next` |
| `zen/claude-3-5-sonnet-20241022` | `claude-sonnet` |
| `zen/gpt-4o` | `gpt4o` |
| `anthropic/claude-3-5-sonnet-20241022` | `claude-sonnet` |
