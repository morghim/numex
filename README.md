# OpenCode GitHub Bridge
# جسر OpenCode GitHub

A comprehensive AI development platform that bridges GitHub Projects with specialized AI agents, enabling automated task management, code generation, and intelligent project coordination.

منصة تطوير بالذكاء الاصطناعي تربط GitHub Projects بوكلاء AI متخصصين، مما يتيح إدارة المهام تلقائياً وإنشاء الكود وتنسيق المشاريع الذكية.

---

## 📖 Getting Started / البدء

**New to the platform?** Start with the **[Complete User Guide](docs/USER_GUIDE.md)** for detailed step-by-step instructions.

**Need a quick reference?** Check the **[Quick Reference Guide](docs/QUICK_REFERENCE.md)** for common commands.

---

## 🚀 Features / الميزات

- ✅ **Multi-Project Support** - Manage multiple projects independently
- ✅ **Specialized AI Agents** - Backend, Frontend, QA, DevOps agents
- ✅ **Automatic Codebase Analysis** - Detects project structure and sets up agents
- ✅ **GitHub Projects Integration** - Bidirectional sync with GitHub Projects
- ✅ **Temporal Workflows** - Robust workflow orchestration
- ✅ **Shared Memory v2** - Episodic + Semantic + Procedural memory with scoped retention
- ✅ **Hybrid Retrieval Ranking** - Semantic + symbolic filtering with retrieval trace IDs
- ✅ **Smart Rules Engine** - Dynamic rules with confidence, priority, TTL, and conflict precedence
- ✅ **Skill System v2** - Context-aware skill matching with versioned promotion/rollback
- ✅ **Decision Policy + Confidence Gating** - Agent/skill/model selection by impact/risk/confidence/cost/deadline
- ✅ **Stage-Based Model Routing** - Separate routing for `triage`, `planning`, `coding`, and `review`
- ✅ **Agent Runtime Routing** - Switch between Cursor and opencode per stage; local Qwen3-Coder-Next via `Dockerfile.llm`; OpenRouter cloud fallback
- ✅ **Critic Merge for Parallel Subagents** - Final confidence verdict and conflict detection
- ✅ **KPI Dashboard** - First-pass success, reopen rate, suggestion acceptance, rule/skill effectiveness
- ✅ **Output Contracts** - Structured planning/review/decision contracts for safer automation
- ✅ **CLI Management** - Full command-line interface
- ✅ **Task Lifecycle** - Backlog → Ready → In Progress → Testing → Done

---

## 🧠 Blueprint v2 Highlights / أبرز تحديثات Blueprint v2

- **Unified Learning Decision Loop**: Every run captures experience, learns patterns, and improves future decisions.
- **Experience Objects**: Execution context now records prompt context, tools, diff, verification, confidence, and outcome.
- **Suggestion Stages**: Pre-, during-, and post-execution guidance is generated and tracked.
- **Policy-Driven Escalation**: High-risk or low-confidence work is routed to reviewer/critic checkpoints.
- **KPI-Driven Optimization**: Use `metrics kpi` and `/api/kpi/*` endpoints to tune behavior from measurable outcomes.

---

## 📋 Prerequisites / المتطلبات

- Node.js 18+ and npm
- Docker and Docker Compose (for Temporal)
- GitHub CLI (`gh`) - [Install](https://cli.github.com/)
- Cursor CLI (`agent`) - Should be installed at `/home/github/.local/bin/agent`

---

## 🛠️ Installation / التثبيت

### 1. Clone and Install

```bash
git clone <repository-url>
cd opencode-github-bridge
npm install
npm run build
```

### 2. Setup Temporal

Temporal is required for workflow orchestration. It includes:
- Temporal server (localhost:7233)
- Temporal UI (http://localhost:8080)
- PostgreSQL database

```bash
npm run temporal:setup
# Or manually:
docker-compose up -d
```

**Verify Temporal is running:**
```bash
docker ps | grep temporal
# Access Temporal UI: http://localhost:8080
```

### 3. Configure Environment

```bash
# Copy environment template
cp .env.example .env

# Edit .env with your settings
nano .env  # or use your preferred editor
```

**Required Configuration:**
```bash
# Server
PORT=8081
OPENCODE_SERVER_URL=http://localhost:8080
WORKSPACE_PATH=./workspaces/my-project

# GitHub (get token from: https://github.com/settings/tokens)
GITHUB_TOKEN=your_github_personal_access_token
GITHUB_WEBHOOK_SECRET=your_webhook_secret  # Generate with: openssl rand -hex 32

# AI Model Routing (global fallback + stage-based overrides)
MODEL=auto
MODEL_TRIAGE=openai/gpt-4o-mini
MODEL_PLANNING=anthropic/claude-3-5-sonnet-20241022
MODEL_CODING=anthropic/claude-3-5-sonnet-20241022
MODEL_REVIEW=openai/gpt-4o

# Temporal
TEMPORAL_AGENT_ACTIVITY_TIMEOUT_MS=5400000
TEMPORAL_AGENT_PROCESS_TIMEOUT_MS=5400000

# Features
ENABLE_SUBAGENTS=true
METRICS_ENABLED=true
EMBEDDING_MODEL=BGESmallEN
LEARNING_PATTERN_THRESHOLD=3
LEARNING_RULE_THRESHOLD=3
```

### 4. Verify Setup

```bash
# Check system status
npm run cli system status

# Expected output:
# ✅ Temporal: Connected
# ✅ GitHub CLI: Authenticated
# ✅ Agent CLI: Available
# ✅ Database: Ready
```

---

## 🎯 Quick Start / البدء السريع

### Step 1: Initialize Your First Project

```bash
npm run init
```

The interactive init script will guide you through:
1. **Project Name**: Alphanumeric with hyphens/underscores (e.g., `my-web-app`)
2. **GitHub Repository**: Format `owner/repo` (e.g., `github/my-repo`)
3. **Workspace Path**: Where project files will be stored
4. **Clone Repository**: Option to clone the repo automatically
5. **GitHub Project ID**: Optional - link to existing GitHub Project
6. **Codebase Analysis**: Automatically detects project structure and sets up agents

**Example:**
```bash
? Project name: my-web-app
? GitHub repository (owner/repo): github/my-web-app
? Workspace path: ./workspaces/my-web-app
? Clone repository? Yes
? GitHub Project ID (optional): 12345678
```

### Step 2: Start Temporal Worker

**Important:** The worker must be running for workflows to execute.

```bash
# Start worker (keep this running in a separate terminal)
npm run worker
```

The worker:
- Connects to Temporal server
- Registers activities and workflows
- Executes workflows and processes tasks
- Monitors for new work

### Step 3: Sync from GitHub

```bash
# Sync tasks from GitHub Project
npm run cli sync now --workspace ./workspaces/my-project

# Or sync via Temporal workflow (recommended)
npm run cli sync now --workspace ./workspaces/my-project --temporal
```

### Step 4: Manage Tasks

```bash
# List all tasks
npm run cli task list --workspace ./workspaces/my-project

# List tasks by state
npm run cli task list --workspace ./workspaces/my-project --state ready

# Start a task (assigns to agent and moves to IN_PROGRESS)
npm run cli task start <task-id> --workspace ./workspaces/my-project

# View task details
npm run cli task show <task-id> --workspace ./workspaces/my-project

# Move task to new state
npm run cli task move <task-id> done --workspace ./workspaces/my-project
```

### Step 5: Monitor Progress

```bash
# Check system status
npm run cli system status

# View workflows
npm run cli workflow list

# View KPI dashboard
npm run cli metrics kpi --workspace ./workspaces/my-project --days 30

# Access Temporal UI
# Open http://localhost:8080 in your browser
```

**For detailed instructions, see the [Complete User Guide](docs/USER_GUIDE.md)**

---

## 📖 CLI Commands / أوامر CLI

> **Note:** All commands can be run with `npm run cli <command>` or `opencode-bridge <command>`

### Project Commands

```bash
# List all projects
npm run cli project list

# Show project details
npm run cli project show <name> --workspace ./workspaces/my-project

# Add new project manually
npm run cli project add <name> <owner/repo> <workspace-path> --project-id <id>

# Check project status
npm run cli project status <name> --workspace ./workspaces/my-project
```

### Task Commands

```bash
# List tasks (all or by state)
npm run cli task list --workspace ./workspaces/my-project
npm run cli task list --workspace ./workspaces/my-project --state in_progress

# Show task details
npm run cli task show <task-id> --workspace ./workspaces/my-project

# Start a task (assigns to agent)
npm run cli task start <task-id> --workspace ./workspaces/my-project

# Assign task to specific agent
npm run cli task assign <task-id> <agent-id> --workspace ./workspaces/my-project

# Move task to new state
npm run cli task move <task-id> <state> --workspace ./workspaces/my-project
```

**Task States:** `backlog` → `ready` → `in_progress` → `testing` → `done` (or `blocked`, `review`)

### Agent Commands

```bash
# List agents (enabled or all)
npm run cli agent list --workspace ./workspaces/my-project
npm run cli agent list --workspace ./workspaces/my-project --all

# Show agent details
npm run cli agent show <agent-id> --workspace ./workspaces/my-project

# Enable/disable agents
npm run cli agent enable <agent-id> --workspace ./workspaces/my-project
npm run cli agent disable <agent-id> --workspace ./workspaces/my-project
```

**Agent Types:** `orchestrator`, `backend`, `frontend`, `qa`, `devops`, `generic`

### Sync Commands

```bash
# Sync from GitHub (direct)
npm run cli sync now --workspace ./workspaces/my-project

# Sync via Temporal workflow
npm run cli sync now --workspace ./workspaces/my-project --temporal

# Check sync status
npm run cli sync status --workspace ./workspaces/my-project
```

### Skills Commands

```bash
# List available skills
npm run cli skill list --workspace ./workspaces/my-project

# Show skill details
npm run cli skill show <skill-name> --workspace ./workspaces/my-project
```

### Metrics Commands

```bash
# KPI dashboard (learning decision loop)
npm run cli metrics kpi --workspace ./workspaces/my-project --days 30

# Operational dashboard
npm run cli metrics dashboard --workspace ./workspaces/my-project

# Agent-specific metrics
npm run cli metrics agent backend --workspace ./workspaces/my-project

# Task-specific metrics
npm run cli metrics task <task-id> --workspace ./workspaces/my-project

# Export metrics
npm run cli metrics export --workspace ./workspaces/my-project --format json
```

### Knowledge Base Commands

```bash
# List knowledge entries
npm run cli kb list --workspace ./workspaces/my-project
npm run cli kb list --workspace ./workspaces/my-project --type api

# Search knowledge
npm run cli kb search "query" --workspace ./workspaces/my-project
npm run cli kb semantic-search "query" --workspace ./workspaces/my-project

# Show entry details
npm run cli kb show <entry-id> --workspace ./workspaces/my-project
```

### Workflow Commands

```bash
# List all workflows
npm run cli workflow list

# Show workflow status
npm run cli workflow status <workflow-id>

# Cancel a workflow
npm run cli workflow cancel <workflow-id>
```

### System Commands

```bash
# Comprehensive system status
npm run cli system status

# View system logs
npm run cli system logs
npm run cli system logs --tail 50 --follow

# View configuration
npm run cli system config
```

**For complete command reference (including agent ask/todos/check-mcp/complex-workflow, workflow discovery/discuss/scheduler, status, session, workspace, backlog, backlog-processor), see [Quick Reference Guide](docs/QUICK_REFERENCE.md).**

---

## 🏗️ Architecture / البنية المعمارية

### Project Structure

```
opencode-github-bridge/
├── src/
│   ├── cli/                    # CLI commands
│   ├── config/                 # Configuration
│   ├── database/               # Database layer
│   │   ├── migrations/         # Database migrations
│   │   └── repositories/       # Repository pattern
│   ├── services/               # Business logic
│   ├── temporal/               # Temporal integration
│   │   ├── activities/         # Temporal activities
│   │   ├── workflows/          # Temporal workflows
│   │   └── workers/            # Temporal workers
│   └── utils/                  # Utilities
├── scripts/
│   ├── init.ts                 # Project initialization
│   └── temporal-setup.sh       # Temporal setup
├── docker-compose.yml           # Temporal Docker setup
└── .env.temporal               # Temporal configuration
```

### Components

1. **CLI Layer** - Command-line interface for management
2. **Services Layer** - Business logic (projects, tasks, agents, sync)
3. **Repository Layer** - Data access abstraction
4. **Database Layer** - SQLite storage (per project)
5. **Temporal Layer** - Workflow orchestration
6. **Agent Layer** - AI agent management (Cursor CLI)
7. **GitHub Layer** - GitHub integration (gh CLI)

---

## 🔧 Configuration / التكوين

### Environment Variables

**Server Configuration:**
```bash
PORT=8081                                    # Webhook server port
OPENCODE_SERVER_URL=http://localhost:8080   # OpenCode server URL
```

**GitHub Configuration:**
```bash
GITHUB_TOKEN=your_token                     # Personal Access Token (repo scope)
GITHUB_WEBHOOK_SECRET=your_secret           # Webhook verification secret
```

**Model Configuration:**
```bash
MODEL=auto                                  # Global fallback model
MODEL_TRIAGE=openai/gpt-4o-mini             # Stage model for triage
MODEL_PLANNING=anthropic/claude-3-5-sonnet-20241022
MODEL_CODING=anthropic/claude-3-5-sonnet-20241022
MODEL_REVIEW=openai/gpt-4o
# If MODEL_* is not set, routing falls back to MODEL
```

**Temporal Configuration:**
```bash
TEMPORAL_AGENT_ACTIVITY_TIMEOUT_MS=5400000   # Activity timeout (90 minutes)
TEMPORAL_AGENT_PROCESS_TIMEOUT_MS=5400000    # Process timeout (90 minutes)
```

**Feature Flags:**
```bash
ENABLE_SUBAGENTS=true                       # Enable subagent feature
SUBAGENT_COMPLEXITY_THRESHOLD=5              # Complexity threshold
METRICS_ENABLED=true                         # Enable metrics collection
```

**Agent Configuration:**
```bash
AGENT_CMD=/home/github/.local/bin/agent     # Path to Cursor CLI agent
```

### Project Configuration

Each project stores configuration in `.opencode/config.json`:
```json
{
  "name": "my-project",
  "githubRepo": "owner/repo",
  "githubProjectId": "12345678",
  "workspacePath": "./workspaces/my-project",
  "createdAt": "2026-01-23T10:00:00Z",
  "agents": {
    "backend": { "enabled": true },
    "frontend": { "enabled": true }
  }
}
```

### Project Structure

Each project creates:
```
workspaces/my-project/
├── .opencode/
│   ├── database.db          # SQLite database
│   ├── config.json          # Project configuration
│   ├── snapshots/           # Workspace snapshots for agents
│   └── skills/              # Project-specific skills
└── [your project files]
```

**For detailed configuration guide, see [User Guide - Configuration](docs/USER_GUIDE.md#configuration)**

---

## 📚 Documentation / التوثيق

### Essential Guides

- **[📖 Complete User Guide](docs/USER_GUIDE.md)** - Comprehensive platform usage guide with:
  - Step-by-step installation and setup
  - Detailed command reference
  - Common workflows and examples
  - Configuration guide
  - Troubleshooting solutions
  - Best practices

- **[⚡ Quick Reference](docs/QUICK_REFERENCE.md)** - Quick command reference for daily use

### Additional Documentation

- **[👨‍💻 Developer Guide](docs/DEVELOPER_GUIDE.md)** - Developer documentation and architecture
- **[🚀 Quick Start](docs/QUICK_START.md)** - Quick start guide
- **[📊 Implementation Status](IMPLEMENTATION_STATUS.md)** - Detailed implementation status
- **[📁 All Documentation](docs/)** - Complete documentation directory

---

## 🎯 Key Concepts / المفاهيم الرئيسية

### Projects

Each project is isolated with its own:
- Database (`.opencode/database.db`)
- Workspace snapshots (`.opencode/snapshots/`)
- Agent configurations
- Knowledge base

### Agents

Agents are automatically configured based on codebase analysis:
- **Orchestrator** - Coordinates tasks and workflows
- **Backend** - API and server-side development
- **Frontend** - UI and client-side development
- **QA** - Testing and quality assurance
- **DevOps** - CI/CD and infrastructure

### Tasks

Tasks follow a lifecycle:
```
BACKLOG → READY → IN_PROGRESS → TESTING → DONE
```

Tasks can be:
- Blocked by dependencies
- Assigned to agents
- Synced with GitHub Projects

### Knowledge Base

Agents share knowledge through the Knowledge Base:
- API contracts
- Component specifications
- Test results
- Design decisions

### Unified Learning Decision Loop (Blueprint v2)

Execution intelligence is now policy-driven and memory-backed:
- **Shared memory scopes**: `global`, `org`, `project`, `task`, `agent-session`
- **Decision policy scoring**: impact, risk, confidence, cost, deadline
- **Confidence gates**: low confidence/high risk triggers escalation
- **Parallel subagents + critic merge**: coordinated execution with final verdict
- **KPI feedback loop**: outcomes feed dashboard metrics and rule/skill tuning

---

## 🔄 Typical Workflow / سير العمل النموذجي

### Complete Development Workflow

1. **Initial Setup**
   ```bash
   npm install
   npm run temporal:setup
   cp .env.example .env  # Configure with your tokens
   npm run init  # Initialize project
   ```

2. **Start Worker** (in separate terminal)
   ```bash
   npm run worker
   ```

3. **Sync from GitHub**
   ```bash
   npm run cli sync now --workspace ./workspaces/my-project
   ```

4. **View and Start Tasks**
   ```bash
   # List available tasks
   npm run cli task list --workspace ./workspaces/my-project --state ready
   
   # Start a task
   npm run cli task start <task-id> --workspace ./workspaces/my-project
   ```

5. **Monitor Progress**
   - **Temporal UI**: http://localhost:8080 (view workflows)
   - **CLI Status**: `npm run cli system status`
   - **Task Status**: `npm run cli task list --workspace ./workspaces/my-project`

6. **Review and Complete**
   ```bash
   # Review task results
   npm run cli task show <task-id> --workspace ./workspaces/my-project
   
   # Move to testing
   npm run cli task move <task-id> testing --workspace ./workspaces/my-project
   
   # Mark as done
   npm run cli task move <task-id> done --workspace ./workspaces/my-project
   ```

### Task Lifecycle

```
BACKLOG → READY → IN_PROGRESS → TESTING → DONE
   ↓         ↓
BLOCKED   REVIEW
```

**For detailed workflow examples, see [User Guide - Common Workflows](docs/USER_GUIDE.md#common-workflows)**

---

## 🧪 Development / التطوير

### Run in Development Mode

```bash
# Start Temporal
npm run temporal:setup

# Start worker (in separate terminal)
npm run worker

# Use CLI
npm run cli <command>
```

### Build

```bash
npm run build
```

### Testing

```bash
npm test
```

---

## 📝 Scripts / السكريبتات

- `npm run init` - Initialize new project
- `npm run cli` - Run CLI commands
- `npm run worker` - Start Temporal worker
- `npm run temporal:setup` - Setup Temporal with Docker
- `npm run build` - Build TypeScript
- `npm test` - Run tests

---

## 🔐 Security / الأمان

- Workspace snapshots protect original repositories
- Agents work in isolated environments
- Database per project (isolation)
- GitHub authentication via `gh` CLI

---

## 🐛 Troubleshooting / حل المشاكل

### Temporal Not Running

**Symptoms:** Workflows fail, worker can't connect

```bash
# Check Docker containers
docker ps

# Check Temporal logs
docker-compose logs temporal

# Restart Temporal
docker-compose restart

# Verify Temporal UI
# Open http://localhost:8080
```

### GitHub CLI Not Authenticated

**Symptoms:** Sync fails, authentication errors

```bash
# Check authentication status
gh auth status

# Login if needed
gh auth login

# Verify token
gh api user
```

### Agent Command Not Found

**Symptoms:** Agent execution fails, "command not found"

```bash
# Check if agent exists
which agent

# Set environment variable
export AGENT_CMD=/home/github/.local/bin/agent

# Or add to .env file
echo "AGENT_CMD=/home/github/.local/bin/agent" >> .env
```

### Project Not Found

**Symptoms:** "Project not found" errors

```bash
# Verify workspace path
ls -la ./workspaces/my-project/.opencode/

# Check database exists
ls -la ./workspaces/my-project/.opencode/database.db

# Verify config exists
cat ./workspaces/my-project/.opencode/config.json
```

### Sync Errors

**Symptoms:** GitHub sync fails, tasks not syncing

```bash
# Check sync status
npm run cli sync status --workspace ./workspaces/my-project

# Verify GitHub Project ID
npm run cli project show --workspace ./workspaces/my-project

# Check GitHub token
gh auth status

# Try manual sync
npm run cli sync now --workspace ./workspaces/my-project
```

### Worker Not Processing Tasks

**Symptoms:** Tasks stuck, workflows not executing

```bash
# Check if worker is running
ps aux | grep "npm run worker"

# Restart worker
# Stop current worker (Ctrl+C), then:
npm run worker

# Check Temporal connection
npm run cli system status

# Verify workflows in Temporal UI
# http://localhost:8080
```

**For more troubleshooting help, see [User Guide - Troubleshooting](docs/USER_GUIDE.md#troubleshooting)**

---

## 📄 License

MIT

---

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

---

## 📞 Support

For issues and questions, please open an issue on GitHub.

---

---

## 🎓 Learning Resources / موارد التعلم

- **New Users**: Start with the [Complete User Guide](docs/USER_GUIDE.md)
- **Quick Commands**: Use the [Quick Reference](docs/QUICK_REFERENCE.md)
- **Developers**: See the [Developer Guide](docs/DEVELOPER_GUIDE.md)
- **Architecture**: Check [Architecture Documentation](docs/ARCHITECTURE.md)

---

*Last Updated: February 2026 - Blueprint v2 docs added (Shared Memory, Rules/Skills v2, Decision Policy, KPI Dashboard)*
