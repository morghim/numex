# Quick Reference / مرجع سريع
# OpenCode GitHub Bridge

## Common Commands / الأوامر الشائعة

### GitHub Mention Commands / أوامر المنشن في GitHub

Use these in **Issue/PR comments**: `@numrh-saas /command`.

| Command | Where | Description |
|---------|-------|-------------|
| `/fix` | Issues, PRs | Agent fixes the issue, creates PR |
| `/implement` | Issues, PRs | Agent implements from description |
| `/continue` | Issues, PRs | Resume existing session |
| `/review` | PRs only | AI code review with inline comments |
| `/plan` | Issues, PRs | Generate implementation plan |
| `/build-and-fix` | Issues, PRs | Build; if fails, agent fixes |
| `/check` | Issues, PRs | Run safe checks (`yarn build`) |
| `/tests [full]` | Issues, PRs | Run tests; `full` adds `yarn test` |
| `/lint` | Issues, PRs | Run linting |
| `/refactor` | Issues, PRs | Agent refactors code quality |
| `/security` | PRs only | Security-focused review |
| `/diff-summary` | PRs only | Summarize PR diff |
| `/commit-push <msg>` | Issues, PRs | Commit and push with message |
| `/scope` | Issues, PRs | Analyze change scope |
| `/explain` | Issues, PRs | Explain implementation |
| `/summarize` | Issues, PRs | Summarize thread |
| `/closeout` | Issues, PRs | Write closeout notes |
| `/rerun` | Issues, PRs | Re-run last command |

**Idempotency**: Repeating the same command returns "Already processed". Use `/rerun` or add `force`.

> Full details: [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md)

### Setup / الإعداد

```bash
# Install dependencies
npm install

# Setup Temporal
npm run temporal:setup

# Initialize project
npm run init
```

### Daily Operations / العمليات اليومية

```bash
# Start worker (required for workflows)
npm run worker

# Sync from GitHub
npm run cli sync now --workspace ./workspaces/my-project

# List tasks
npm run cli task list --workspace ./workspaces/my-project
npm run cli task list --workspace ./workspaces/my-project --state in_progress

# Start a task
npm run cli task start <task-id> --workspace ./workspaces/my-project

# Assign task to agent
npm run cli task assign <task-id> <agent-id> --workspace ./workspaces/my-project

# Move task to new state
npm run cli task move <task-id> ready --workspace ./workspaces/my-project
npm run cli task move <task-id> done --workspace ./workspaces/my-project

# View task details
npm run cli task show <task-id> --workspace ./workspaces/my-project
```

### Project Management / إدارة المشاريع

```bash
# List projects
npm run cli project list

# Show project details
npm run cli project show <name> --workspace ./workspaces/my-project

# Add new project
npm run cli project add <name> <owner/repo> <workspace-path>
```

### Agent Management / إدارة الوكلاء

```bash
# List agents
npm run cli agent list --workspace ./workspaces/my-project
npm run cli agent list --workspace ./workspaces/my-project --all

# Show agent details
npm run cli agent show <agent-id> --workspace ./workspaces/my-project

# Enable/disable agents
npm run cli agent enable <agent-id> --workspace ./workspaces/my-project
npm run cli agent disable <agent-id> --workspace ./workspaces/my-project
```

### Skills / المهارات

```bash
# List skills
npm run cli skill list --workspace ./workspaces/my-project

# Show skill details
npm run cli skill show <skill-name> --workspace ./workspaces/my-project

# Add skill from URL or GitHub (preview + confirm; use --yes or --dry-run for non-interactive)
npm run cli skill add https://raw.githubusercontent.com/org/repo/main/skills/foo.md --workspace ./workspaces/my-project
npm run cli skill add owner/repo --yes --workspace ./workspaces/my-project

# Add rule from URL or GitHub (same flow; writes to .cursur/rules/)
npm run cli cursur rule add owner/repo/path/to/rule.mdc --dry-run --workspace ./workspaces/my-project
npm run cli cursur rule add https://example.com/rule.mdc --yes --workspace ./workspaces/my-project
```

> Add-from-URL details (options, flow): [CURSUR_USAGE.md](CURSUR_USAGE.md)

### Learning Loop / حلقة التعلم

```bash
# View detected task patterns
npm run cli learning patterns --workspace ./workspaces/my-project

# View auto-generated skills
npm run cli learning skills --workspace ./workspaces/my-project

# View auto-generated rules
npm run cli learning rules --workspace ./workspaces/my-project

# View learning statistics
npm run cli learning stats --workspace ./workspaces/my-project

# Change skill status (draft, active, disabled, archived)
npm run cli learning skill-status <skill-id> <status> --workspace ./workspaces/my-project
```

> Full details: [LEARNING_LOOP_GUIDE.md](LEARNING_LOOP_GUIDE.md)

### Knowledge Base / قاعدة المعرفة

```bash
# List knowledge entries
npm run cli kb list --workspace ./workspaces/my-project
npm run cli kb list --workspace ./workspaces/my-project --type api

# Text search
npm run cli kb search "query" --workspace ./workspaces/my-project

# Semantic search (vector similarity)
npm run cli kb semantic-search "natural language query" --workspace ./workspaces/my-project
```

### Metrics / المقاييس

```bash
# KPI dashboard (learning decision loop)
npm run cli metrics kpi --workspace ./workspaces/my-project --days 30

# Operational dashboard
npm run cli metrics dashboard --workspace ./workspaces/my-project

# Agent and task metrics
npm run cli metrics agent backend --workspace ./workspaces/my-project
npm run cli metrics task <task-id> --workspace ./workspaces/my-project

# Export metrics
npm run cli metrics export --workspace ./workspaces/my-project --format json
```

### Monitoring / المراقبة

```bash
# System status
npm run cli system status

# Project status
npm run cli project status <name> --workspace ./workspaces/my-project

# Sync status
npm run cli sync status --workspace ./workspaces/my-project

# Workflow status
npm run cli workflow list
npm run cli workflow status <workflow-id>

# Temporal UI
open http://localhost:8080
```

---

## File Locations / مواقع الملفات

### Project Files

- Database: `./workspaces/<project>/.opencode/database.db`
- Config: `./workspaces/<project>/.opencode/config.json`
- Snapshots: `./workspaces/<project>/.opencode/snapshots/`

### Configuration Files

- Temporal: `.env.temporal`
- Package: `package.json`
- TypeScript: `tsconfig.json`

---

## Environment Variables / متغيرات البيئة

```bash
# Server
PORT=8081
OPENCODE_SERVER_URL=http://localhost:8080

# GitHub
GITHUB_TOKEN=your_github_token
GITHUB_WEBHOOK_SECRET=your_webhook_secret
GITHUB_REVIEW_TOKEN=your_review_token    # Optional, falls back to GITHUB_TOKEN

# Model
MODEL=auto
MODEL_TRIAGE=openai/gpt-4o-mini
MODEL_PLANNING=anthropic/claude-3-5-sonnet-20241022
MODEL_CODING=anthropic/claude-3-5-sonnet-20241022
MODEL_REVIEW=openai/gpt-4o

# Temporal
TEMPORAL_AGENT_ACTIVITY_TIMEOUT_MS=600000
TEMPORAL_AGENT_PROCESS_TIMEOUT_MS=600000

# Features
ENABLE_SUBAGENTS=true
SUBAGENT_COMPLEXITY_THRESHOLD=5
METRICS_ENABLED=true

# Agent
AGENT_CMD=/home/github/.local/bin/agent

# Learning Loop
EMBEDDING_MODEL=BGESmallEN
LEARNING_PATTERN_THRESHOLD=3
LEARNING_RULE_THRESHOLD=3
```

---

## Task States / حالات المهام

- `backlog` → `ready` → `in_progress` → `testing` → `done`
- Can also be: `blocked`, `review`

---

## Agent Types / أنواع الوكلاء

- `orchestrator` - Coordination
- `backend` - Backend development
- `frontend` - Frontend development
- `qa` - Testing
- `devops` - Infrastructure
- `generic` - General tasks

---

## Knowledge Base Types / أنواع قاعدة المعرفة

- `api` - API contracts
- `component` - UI components
- `test` - Test cases
- `decision` - Design decisions
- `documentation` - Docs
- `other` - General entries

---

## REST API Endpoints / نقاط نهاية API

### Learning Loop API

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/learning/skills` | List auto-generated skills |
| GET | `/api/learning/rules` | List auto-generated rules |
| GET | `/api/learning/patterns` | List detected task patterns |
| GET | `/api/learning/stats` | Learning loop statistics |
| PATCH | `/api/learning/skills/:id/status` | Change skill status |
| PATCH | `/api/learning/rules/:id/status` | Change rule status |

### KPI API

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/kpi/dashboard` | Get KPI dashboard (supports `workspacePath`, `days`, `projectId`) |
| POST | `/api/kpi/snapshot` | Persist KPI snapshot |

All endpoints require `Authorization: Bearer <token>` header.

---

## Troubleshooting / حل المشاكل

### Temporal Not Running
```bash
docker-compose restart
docker-compose logs temporal
```

### GitHub CLI Issues
```bash
gh auth login
gh auth status
```

### Agent Not Found
```bash
export AGENT_CMD=/path/to/agent
```

### Rollback worker/workflow changes
See [WORKER_WORKFLOW_ROLLBACK.md](WORKER_WORKFLOW_ROLLBACK.md). Quick steps: revert code (`git revert HEAD` or checkout previous tag), rebuild, then restart workers (`./scripts/scale-workers.sh restart` or `docker compose up -d --build temporal-worker`).

---

## Common Workflows / سير العمل الشائعة

### Initial Setup
```bash
npm install
npm run temporal:setup
cp .env.example .env  # Edit with your tokens
npm run init
npm run worker  # In separate terminal
```

### Daily Workflow
```bash
# Sync latest tasks
npm run cli sync now --workspace ./workspaces/my-project

# View ready tasks
npm run cli task list --workspace ./workspaces/my-project --state ready

# Start a task
npm run cli task start <task-id> --workspace ./workspaces/my-project

# Monitor in Temporal UI
# http://localhost:8080
```

### PR Review Workflow
```bash
# On a PR comment:
@numrh-saas /review

# For security-focused review:
@numrh-saas /security

# Check what the reviewer has learned:
npm run cli learning rules --workspace ./workspaces/my-project
```

### Build-and-Fix Workflow
```bash
# On any Issue/PR comment:
@numrh-saas /build-and-fix

# Check build fix patterns:
npm run cli learning patterns --workspace ./workspaces/my-project
```

---

## Documentation Index / فهرس التوثيق

- [USER_GUIDE.md](USER_GUIDE.md) - Complete user guide
- [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md) - All webhook commands
- [LEARNING_LOOP_GUIDE.md](LEARNING_LOOP_GUIDE.md) - Learning loop system
- [PR_REVIEW_GUIDE.md](PR_REVIEW_GUIDE.md) - PR review workflow
- [BUILD_AND_FIX_GUIDE.md](BUILD_AND_FIX_GUIDE.md) - Build-and-fix workflow
- [ARCHITECTURE.md](ARCHITECTURE.md) - System architecture
- [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md) - Developer guide
- [API_REFERENCE.md](API_REFERENCE.md) - API documentation

---

*For detailed documentation, see [USER_GUIDE.md](USER_GUIDE.md)*
