# User Guide / دليل المستخدم
# OpenCode GitHub Bridge - Complete Platform Usage Guide

## Table of Contents / المحتويات

1. [Getting Started](#getting-started)
2. [Installation & Setup](#installation--setup)
3. [Project Management](#project-management)
4. [Task Management](#task-management)
5. [Agent Management](#agent-management)
6. [GitHub Integration](#github-integration)
7. [Webhook Commands](#webhook-commands)
8. [Skills System](#skills-system)
9. [Blueprint v2: Unified Learning Decision Loop](#blueprint-v2-unified-learning-decision-loop)
10. [Shared Memory & Retrieval](#shared-memory--retrieval)
11. [Decision Policy & Model Routing](#decision-policy--model-routing)
12. [Learning Loop](#learning-loop)
13. [Metrics & Monitoring](#metrics--monitoring)
14. [Temporal Workflows](#temporal-workflows)
15. [Knowledge Base](#knowledge-base)
16. [Configuration](#configuration)
17. [Common Workflows](#common-workflows)
18. [Troubleshooting](#troubleshooting)
19. [Best Practices](#best-practices)

---

## Getting Started / البدء

### What is OpenCode GitHub Bridge?

OpenCode GitHub Bridge is an AI-powered development platform that:
- **Connects GitHub Projects** with specialized AI agents
- **Automates task management** and code generation
- **Coordinates multiple AI agents** (Backend, Frontend, QA, DevOps)
- **Syncs bidirectionally** with GitHub Projects
- **Manages workflows** using Temporal orchestration
- **Shares knowledge** between agents through a knowledge base

### Key Concepts

- **Projects**: Isolated workspaces with their own database, agents, and configuration
- **Tasks**: Work items that flow through states (backlog → ready → in_progress → testing → done)
- **Agents**: Specialized AI agents that work on tasks (orchestrator, backend, frontend, qa, devops)
- **Skills**: Reusable instructions and commands that agents can use
- **Workflows**: Temporal workflows that orchestrate complex multi-step processes
- **Knowledge Base**: Shared context and information between agents

---

## Blueprint v2: Unified Learning Decision Loop

التحديث الجديد يحوّل النظام من تنفيذ خطّي إلى حلقة قرار تعلمية موحدة.
This upgrade moves the platform from linear execution into a unified learning decision loop.

### What changed

- **Contract-first orchestration**: planning/review/decision outputs are validated with strict contracts.
- **Experience capture**: each run stores structured execution evidence for later learning.
- **Policy-based decisions**: orchestration now scores options by impact, risk, confidence, cost, and deadline.
- **Confidence gates**: low confidence or high risk triggers escalation (critic/reviewer/human checkpoint).
- **Closed-loop optimization**: KPI outcomes continuously tune rules, skills, and routing behavior.

---

## Shared Memory & Retrieval

### Memory Layers

- **Episodic Memory**: run/task/PR execution evidence (`input`, tools, diff, verification, feedback).
- **Semantic Memory**: knowledge-base entries + embeddings for natural-language retrieval.
- **Procedural Memory**: learned rules and reusable skills used during execution.

### Memory Scopes

The system stores and retrieves memory by scope:
- `global`
- `org`
- `project`
- `task`
- `agent-session`

### Hybrid Retrieval

Knowledge retrieval is now hybrid:
- Semantic similarity (embeddings)
- Symbolic filters (scope, task, agent, content type, recency, success signals)
- Ranked results with retrieval trace logging for observability

---

## Decision Policy & Model Routing

### Decision Policy

The orchestrator evaluates:
- **impact**
- **risk**
- **confidence**
- **cost**
- **deadline urgency**

This score determines:
- selected agent
- selected skills
- whether escalation is required

### Suggestion Stages

The workflow generates suggestions at three stages:
- **Pre-execution**: files/risk/strategy guidance
- **During execution**: next-best action and verification cadence
- **Post-execution**: quality verdict + confidence notes

### Stage-Based Model Routing

Routing is configured per stage:
- `triage`
- `planning`
- `coding`
- `review`

Use these environment variables:

```bash
MODEL=auto
MODEL_TRIAGE=openai/gpt-4o-mini
MODEL_PLANNING=anthropic/claude-3-5-sonnet-20241022
MODEL_CODING=anthropic/claude-3-5-sonnet-20241022
MODEL_REVIEW=openai/gpt-4o
```

### Parallel Subagents + Critic Merge

For suitable tasks, subagents run in parallel and a critic merge step outputs:
- merged result
- confidence score
- verdict (`pass` or `needs-review`)
- conflict summary

---

## Installation & Setup / التثبيت والإعداد

### Prerequisites / المتطلبات

Before starting, ensure you have:

1. **Node.js 18+** and npm
   ```bash
   node --version  # Should be 18.0.0 or higher
   npm --version
   ```

2. **Docker and Docker Compose** (for Temporal)
   ```bash
   docker --version
   docker-compose --version
   ```

3. **GitHub CLI** (`gh`) - [Installation Guide](https://cli.github.com/)
   ```bash
   gh --version
   gh auth login  # Authenticate with GitHub
   ```

4. **Cursor CLI** (`agent`) - Should be installed at `/home/github/.local/bin/agent`
   ```bash
   which agent  # Check if agent is in PATH
   # If not found, set: export AGENT_CMD=/path/to/agent
   ```

### Step 1: Clone and Install

```bash
# Clone the repository
git clone <repository-url>
cd opencode-github-bridge

# Install dependencies
npm install

# Build the project
npm run build
```

### Step 2: Setup Temporal

Temporal is used for workflow orchestration. Setup includes:
- Temporal server (localhost:7233)
- Temporal UI (http://localhost:8080)
- PostgreSQL database

```bash
# Start Temporal with Docker
npm run temporal:setup

# Or manually:
docker-compose up -d

# Verify Temporal is running
docker ps | grep temporal
```

**Access Temporal UI**: Open http://localhost:8080 in your browser

### Step 3: Configure Environment

```bash
# Copy environment template
cp .env.example .env

# Edit .env with your settings
nano .env  # or use your preferred editor
```

**Required Environment Variables**:

```bash
# Server Configuration
PORT=8081
OPENCODE_SERVER_URL=http://localhost:8080
WORKSPACE_PATH=./workspaces/my-project

# GitHub Configuration
GITHUB_TOKEN=your_github_personal_access_token
GITHUB_WEBHOOK_SECRET=your_webhook_secret

# OpenCode Agent Configuration
MODEL=auto
MODEL_TRIAGE=openai/gpt-4o-mini
MODEL_PLANNING=anthropic/claude-3-5-sonnet-20241022
MODEL_CODING=anthropic/claude-3-5-sonnet-20241022
MODEL_REVIEW=openai/gpt-4o

# Temporal Configuration
TEMPORAL_AGENT_ACTIVITY_TIMEOUT_MS=600000
TEMPORAL_AGENT_PROCESS_TIMEOUT_MS=600000

# Features
ENABLE_SUBAGENTS=true
SUBAGENT_COMPLEXITY_THRESHOLD=5
METRICS_ENABLED=true
EMBEDDING_MODEL=BGESmallEN
LEARNING_PATTERN_THRESHOLD=3
LEARNING_RULE_THRESHOLD=3
```

**Getting a GitHub Token**:
1. Go to GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Generate new token with `repo` scope
3. Copy token to `.env` file

**Generating Webhook Secret**:
```bash
openssl rand -hex 32
```

### Step 4: Verify Setup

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

## Project Management / إدارة المشاريع

### Creating Your First Project

#### Method 1: Interactive Initialization (Recommended)

```bash
npm run init
```

The init script will guide you through:
1. **Project Name**: Alphanumeric with hyphens/underscores (e.g., `my-web-app`)
2. **GitHub Repository**: Format `owner/repo` (e.g., `github/my-repo`)
3. **Workspace Path**: Where project files will be stored (e.g., `./workspaces/my-web-app`)
4. **Clone Repository**: Option to clone the repo automatically
5. **GitHub Project ID**: Optional - link to existing GitHub Project
6. **Codebase Analysis**: Automatically detects project structure and sets up agents

**Example Session**:
```
? Project name: my-web-app
? GitHub repository (owner/repo): github/my-web-app
? Workspace path: ./workspaces/my-web-app
? Clone repository? Yes
? GitHub Project ID (optional): 12345678
```

#### Method 2: Manual Project Creation

```bash
npm run cli project add my-project owner/repo ./workspaces/my-project --project-id 12345678
```

### Viewing Projects

```bash
# List all projects
npm run cli project list

# Show project details
npm run cli project show my-project --workspace ./workspaces/my-project

# Check project status
npm run cli project status my-project --workspace ./workspaces/my-project
```

### Project Structure

Each project creates the following structure:

```
workspaces/my-project/
├── .opencode/
│   ├── database.db          # SQLite database
│   ├── config.json          # Project configuration
│   ├── snapshots/           # Workspace snapshots for agents
│   └── skills/              # Project-specific skills
├── [your project files]
└── ...
```

**Key Files**:
- `.opencode/database.db`: All project data (tasks, agents, knowledge base)
- `.opencode/config.json`: Project metadata and GitHub Project ID
- `.opencode/snapshots/`: Isolated workspaces where agents work

### Project Configuration

View and edit project configuration:

```bash
# View config
cat ./workspaces/my-project/.opencode/config.json

# Example config:
{
  "name": "my-project",
  "githubRepo": "owner/repo",
  "githubProjectId": "12345678",
  "workspacePath": "./workspaces/my-project",
  "createdAt": "2026-01-23T10:00:00Z"
}
```

---

## Task Management / إدارة المهام

### Understanding Task States

Tasks flow through these states:

```
BACKLOG → READY → IN_PROGRESS → TESTING → DONE
   ↓         ↓
BLOCKED   REVIEW
```

- **backlog**: New tasks, not yet analyzed
- **ready**: Analyzed and ready for assignment
- **in_progress**: Assigned to agent, being worked on
- **testing**: Code complete, awaiting QA verification
- **done**: Completed and tested
- **blocked**: Waiting on dependencies
- **review**: Ready for human review

### Viewing Tasks

```bash
# List all tasks
npm run cli task list --workspace ./workspaces/my-project

# List tasks by state
npm run cli task list --workspace ./workspaces/my-project --state in_progress

# List tasks in JSON format
npm run cli task list --workspace ./workspaces/my-project --json

# Show specific task details
npm run cli task show <task-id> --workspace ./workspaces/my-project
```

**Example Output**:
```
Tasks
┌──────────┬─────────────────────────────┬──────────────┬─────────────┐
│ ID       │ Title                      │ State        │ Assigned To │
├──────────┼─────────────────────────────┼──────────────┼─────────────┤
│ task-001 │ Implement user authentication│ IN_PROGRESS │ backend     │
│ task-002 │ Add login form              │ READY       │ -           │
│ task-003 │ Write unit tests            │ BACKLOG     │ -           │
└──────────┴─────────────────────────────┴──────────────┴─────────────┘
```

### Managing Task States

```bash
# Move task to new state
npm run cli task move <task-id> ready --workspace ./workspaces/my-project

# Move to in_progress
npm run cli task move <task-id> in_progress --workspace ./workspaces/my-project

# Mark as done
npm run cli task move <task-id> done --workspace ./workspaces/my-project
```

### Assigning Tasks to Agents

```bash
# Assign task to specific agent
npm run cli task assign <task-id> <agent-id> --workspace ./workspaces/my-project

# Example: Assign to backend agent
npm run cli task assign task-001 backend --workspace ./workspaces/my-project

# List available agents first
npm run cli agent list --workspace ./workspaces/my-project
```

### Task Dependencies

Tasks can depend on other tasks:

```bash
# View task dependencies
npm run cli task show <task-id> --workspace ./workspaces/my-project

# Dependencies are shown in task details
```

### Starting Tasks

```bash
# Start a task (moves to IN_PROGRESS and assigns to agent)
npm run cli task start <task-id> --workspace ./workspaces/my-project

# Start with specific agent
npm run cli task start <task-id> --agent <agent-id> --workspace ./workspaces/my-project
```

---

## Agent Management / إدارة الوكلاء

### Agent Types

The platform supports specialized agents:

- **orchestrator**: Coordinates tasks and workflows, makes decisions
- **backend**: Backend/API development, database work
- **frontend**: Frontend/UI development, React/Vue components
- **qa**: Testing and quality assurance, test writing
- **devops**: CI/CD and infrastructure, deployment
- **generic**: General development tasks

### Viewing Agents

```bash
# List enabled agents
npm run cli agent list --workspace ./workspaces/my-project

# List all agents (including disabled)
npm run cli agent list --workspace ./workspaces/my-project --all

# Show agent details
npm run cli agent show backend --workspace ./workspaces/my-project

# Show agent in JSON format
npm run cli agent show backend --workspace ./workspaces/my-project --json
```

**Example Output**:
```
Agents
┌──────────────┬─────────────┬─────────┬─────────────────────────────┐
│ ID           │ Type        │ Status  │ Description                │
├──────────────┼─────────────┼─────────┼─────────────────────────────┤
│ orchestrator │ orchestrator│ enabled │ Coordinates tasks           │
│ backend      │ backend     │ enabled │ Backend development         │
│ frontend     │ frontend    │ enabled │ Frontend development        │
│ qa           │ qa          │ enabled │ Testing and QA             │
│ devops       │ devops      │ disabled│ CI/CD and infrastructure    │
└──────────────┴─────────────┴─────────┴─────────────────────────────┘
```

### Enabling/Disabling Agents

```bash
# Enable an agent
npm run cli agent enable <agent-id> --workspace ./workspaces/my-project

# Disable an agent
npm run cli agent disable <agent-id> --workspace ./workspaces/my-project

# Example: Disable devops agent
npm run cli agent disable devops --workspace ./workspaces/my-project
```

### Ask agent on workspace (codebase + KB context)

Ask the agent a single question with full codebase analysis and optional knowledge-base/learned context (no backlog or issue creation). Same context as backlog smart-add; answer is streamed to stdout.

```bash
# Ask with positional argument
npm run cli agent ask "Where is the API entry point?" --workspace ./workspaces/my-project

# Or use --question
npm run cli agent ask --workspace ./workspaces/my-project --question "How do I run tests?"

# Skip knowledge-base / learned context
npm run cli agent ask "Explain the auth flow" --workspace ./workspaces/my-project --no-kb

# Alias: agent ?
npm run cli agent ? "What does this service do?" --workspace ./workspaces/my-project
```

- **Workspace**: Defaults to selected project or current directory if no project is selected.
- **KB context**: When the workspace has a linked project, auto-rules, auto-skills, and KB entries are injected unless `--no-kb` is set.

### Agent Configuration

Agents are automatically configured during project initialization based on codebase analysis. Configuration includes:
- Model selection
- System prompts
- Available tools
- Workspace settings

View agent configuration:
```bash
npm run cli agent show backend --workspace ./workspaces/my-project --json
```

---

## GitHub Integration / تكامل GitHub

### Setting Up GitHub Project

1. **Create GitHub Project**:
   - Go to your repository on GitHub
   - Click "Projects" tab
   - Create a new project or use existing one
   - Note the Project ID (visible in URL or settings)

2. **Link Project During Init**:
   ```bash
   npm run init
   # When prompted, enter GitHub Project ID
   ```

3. **Link Project Later**:
   ```bash
   # Update project config manually
   # Edit .opencode/config.json and add githubProjectId
   ```

### Syncing from GitHub

```bash
# Sync now (direct sync, no workflow)
npm run cli sync now --workspace ./workspaces/my-project

# Sync via Temporal workflow (recommended for large projects)
npm run cli sync now --workspace ./workspaces/my-project --temporal

# Check sync status
npm run cli sync status --workspace ./workspaces/my-project
```

**What Gets Synced**:
- Tasks from GitHub Project → Local database
- Task state changes
- Task assignments
- Task descriptions and metadata

### Sync Status

```bash
# View sync status
npm run cli sync status --workspace ./workspaces/my-project

# Example output:
# Last sync: 2026-01-23T10:30:00Z
# Status: Success
# Tasks synced: 15
# Errors: 0
```

### Setting Up GitHub Webhook (Optional)

For automatic syncing when GitHub Project changes:

1. **Generate Webhook Secret**:
   ```bash
   openssl rand -hex 32
   # Add to .env: GITHUB_WEBHOOK_SECRET=<generated-secret>
   ```

2. **Configure Webhook in GitHub**:
   - Repository Settings → Webhooks → Add webhook
   - Payload URL: `http://your-server:8081/webhook`
   - Content type: `application/json`
   - Secret: (the secret from step 1)
   - Events: Select "Projects" events

3. **Start Webhook Server**:
   ```bash
   npm run webhook
   # Or in development: npm run webhook:dev
   ```

---

## Webhook Commands / أوامر الويب هوك

### Using Commands in GitHub

Trigger bot commands by mentioning it in any **Issue or PR comment**:

```
@numrh-saas /command [optional extra instructions]
```

### Most Common Commands

| Command | Where | What it does |
|---------|-------|-------------|
| `/fix` | Issues, PRs | Agent fixes the issue and creates a PR |
| `/implement` | Issues, PRs | Agent implements from issue description |
| `/review` | PRs only | AI code review with inline comments |
| `/plan` | Issues, PRs | Generate implementation plan |
| `/build-and-fix` | Issues, PRs | Build; if fails, agent fixes and re-runs |
| `/continue` | Issues, PRs | Resume existing agent session |
| `/check` | Issues, PRs | Run safe checks (`yarn build`) |
| `/tests` | Issues, PRs | Run tests; add `full` for `yarn test` |
| `/lint` | Issues, PRs | Run linting |
| `/refactor` | Issues, PRs | Agent refactors code quality |
| `/security` | PRs only | Security-focused review |
| `/diff-summary` | PRs only | Summarize PR diff |
| `/commit-push` | Issues, PRs | Commit and push with a message |
| `/scope` | Issues, PRs | Analyze change scope |
| `/explain` | Issues, PRs | Explain implementation |
| `/summarize` | Issues, PRs | Summarize thread |
| `/closeout` | Issues, PRs | Write closeout notes |
| `/rerun` | Issues, PRs | Re-run last command |

### Examples

```bash
# Start a fix for an issue
@numrh-saas /fix

# Implement with extra instructions
@numrh-saas /implement Focus on the backend API first

# Review a PR
@numrh-saas /review

# Commit changes
@numrh-saas /commit-push fix: add input validation
```

**Idempotency**: Repeating the same command returns "Already processed". Use `/rerun` or add `force` to re-run.

> For the full command reference with detailed behavior, see **[WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md)**.

---

## Skills System / نظام المهارات

### What are Skills?

Skills are reusable instructions and commands that agents can use. They help agents:
- Follow consistent patterns
- Use project-specific tools
- Apply best practices
- Execute common operations

### Skill Definition (v2)

Each skill is evaluated as:
- **Trigger**: when to use it
- **Preconditions**: what must be true before execution
- **Steps**: actionable implementation sequence
- **Validation**: checks that confirm correctness
- **Metrics**: measurable outcomes (pass-rate, cycle-time, regressions)

### Skill Lifecycle

- Skills are context-matched using task type, files touched, and framework hints.
- Skills can be promoted when outcomes improve and rolled back when performance regresses.
- Versioned skill history enables safer experimentation in production workflows.

### Viewing Skills

```bash
# List all available skills
npm run cli skill list --workspace ./workspaces/my-project

# List in JSON format
npm run cli skill list --workspace ./workspaces/my-project --json

# Show skill details
npm run cli skill show <skill-name> --workspace ./workspaces/my-project
```

### Creating Skills

Skills are stored in `.opencode/skills/` directory. Create a skill file:

```bash
# Create skill directory
mkdir -p ./workspaces/my-project/.opencode/skills

# Create a skill file
nano ./workspaces/my-project/.opencode/skills/my-skill.md
```

**Skill File Format** (see `templates/SKILL.md`):

```markdown
# Skill Name

## Description
Brief description of what this skill does.

## Instructions
Step-by-step instructions for the agent.

## Commands
- `command1`: Description
- `command2`: Description

## Examples
Example usage scenarios.
```

### Using Skills

Agents automatically discover and use skills from:
- Project skills: `.opencode/skills/`
- Global skills: (if configured)

Skills are referenced in agent prompts and can be invoked during task execution.

---

## Learning Loop / حلقة التعلم

### What is the Learning Loop?

The Learning Loop is an automatic improvement system. It observes how agents complete tasks and generates **auto-skills** and **auto-rules** to make future tasks faster and more accurate — without any manual intervention.

### How It Works

1. **Pattern detection** — When the same type of task is completed 3+ times, an auto-skill is generated
2. **Feedback learning** — When the same review feedback appears 3+ times, an auto-rule is generated
3. **Prompt injection** — Active skills and rules are automatically injected into agent prompts

### Rules Engine Behavior (v2)

- Rules include scope, confidence, priority, and TTL metadata.
- Rule conflicts are resolved by precedence: **security > correctness > style**.
- Rule conflict events are logged for later analysis.
- Rule statuses now support: `draft`, `active`, `disabled`, `archived`, `expired`.

### CLI Commands

```bash
# View detected patterns
npm run cli learning patterns --workspace ./workspaces/my-project

# View auto-generated skills
npm run cli learning skills --workspace ./workspaces/my-project

# View auto-generated rules
npm run cli learning rules --workspace ./workspaces/my-project

# View learning statistics
npm run cli learning stats --workspace ./workspaces/my-project

# Change a skill's status (draft, active, disabled, archived)
npm run cli learning skill-status <skill-id> active --workspace ./workspaces/my-project
```

### Semantic Search in Knowledge Base

The Knowledge Base supports both text search and semantic (vector) search:

```bash
# Traditional text search
npm run cli kb search "user authentication" --workspace ./workspaces/my-project

# Semantic search (natural language, uses embeddings)
npm run cli kb semantic-search "how do we handle login?" --workspace ./workspaces/my-project
npm run cli kb semantic-search "error handling patterns" --workspace ./workspaces/my-project --limit 5
```

Semantic search uses the **fastembed** embedding model (`BGESmallEN` by default) for vector similarity. The first run downloads the model automatically.

### Configuration

```bash
# In .env:
EMBEDDING_MODEL=BGESmallEN          # Embedding model name
LEARNING_PATTERN_THRESHOLD=3        # Patterns before auto-skill
LEARNING_RULE_THRESHOLD=3           # Feedback before auto-rule
```

> For the complete guide with API reference, see **[LEARNING_LOOP_GUIDE.md](LEARNING_LOOP_GUIDE.md)**.

---

## Metrics & Monitoring / المقاييس والمراقبة

### Viewing Metrics

```bash
# KPI dashboard (learning decision loop)
npm run cli metrics kpi --workspace ./workspaces/my-project --days 30

# Operational dashboard
npm run cli metrics dashboard --workspace ./workspaces/my-project

# Agent-specific metrics
npm run cli metrics agent backend --workspace ./workspaces/my-project

# Task-specific metrics
npm run cli metrics task <task-id> --workspace ./workspaces/my-project

# Export dashboard metrics
npm run cli metrics export --workspace ./workspaces/my-project --format json
```

### Metrics Types

The platform tracks:
- **First-pass success rate**: Tasks that pass without reopen or critical regression
- **Reopen rate**: Tasks reopened after completion/testing
- **Suggestion acceptance rate**: How often pre/during/post suggestions are followed
- **Rule effectiveness**: Enabled rules that reduce failures
- **Skill ROI**: Time saved and regression reduction from skill usage
- **Cost per successful task**: Runtime/cost normalized by successful outcomes
- **Agent/task dashboards**: Per-agent and per-task diagnostic metrics

### KPI API Endpoints

Authenticated API routes:

```bash
# Get KPI dashboard
GET /api/kpi/dashboard?workspacePath=<path>&days=30&projectId=<optional>

# Persist KPI snapshot
POST /api/kpi/snapshot
{
  "workspacePath": "<path>",
  "days": 30,
  "projectId": "<optional>"
}
```

### Enabling Metrics

Metrics are enabled by default. Configure in `.env`:
```bash
METRICS_ENABLED=true
```

---

## Temporal Workflows / سير عمل Temporal

### What are Workflows?

Temporal workflows orchestrate complex, multi-step processes:
- Task lifecycle management
- GitHub synchronization
- Multi-agent coordination
- Dependency resolution

### Accessing Temporal UI

Open in browser: **http://localhost:8080**

Features:
- View all running workflows
- Check workflow history
- Monitor activity execution
- Debug failed workflows
- View workflow timelines

### Viewing Workflows via CLI

```bash
# List all workflows
npm run cli workflow list

# Show workflow status
npm run cli workflow status <workflow-id>

# Cancel a workflow
npm run cli workflow cancel <workflow-id>
```

### Workflow Types

1. **Task Lifecycle Workflow**: Manages task state transitions
2. **GitHub Sync Workflow**: Synchronizes with GitHub Projects
3. **Agent Coordination Workflow**: Coordinates multi-agent work
4. **Subagent Workflow**: Manages subagent execution for complex tasks

### Starting Temporal Worker

Workflows require a running worker:

```bash
# Start worker (in separate terminal)
npm run worker

# Worker will:
# - Connect to Temporal server
# - Register activities
# - Execute workflows
# - Process tasks
```

**Keep worker running** while using the platform.

---

## Knowledge Base / قاعدة المعرفة

### What is the Knowledge Base?

The Knowledge Base stores shared information between agents:
- API contracts and endpoints
- Component specifications
- Test cases and results
- Design decisions
- Documentation

### Viewing Knowledge

```bash
# List all knowledge entries
npm run cli kb list --workspace ./workspaces/my-project

# List by type
npm run cli kb list --workspace ./workspaces/my-project --type api

# Search knowledge
npm run cli kb search "user API" --workspace ./workspaces/my-project

# Show entry details
npm run cli kb show <entry-id> --workspace ./workspaces/my-project
```

### Knowledge Types

- **api**: API contracts and endpoints
- **component**: UI component specifications
- **test**: Test cases and results
- **decision**: Design decisions
- **documentation**: Documentation entries

### How Agents Use Knowledge

Agents automatically:
- Read relevant knowledge when working on tasks
- Add new knowledge when discovering information
- Share knowledge with other agents
- Update knowledge when information changes

---

## Configuration / التكوين

### Environment Variables

**Server Configuration**:
```bash
PORT=8081                                    # Webhook server port
OPENCODE_SERVER_URL=http://localhost:8080   # OpenCode server URL
```

**GitHub Configuration**:
```bash
GITHUB_TOKEN=your_token                     # GitHub Personal Access Token
GITHUB_WEBHOOK_SECRET=your_secret           # Webhook verification secret
```

**Model Configuration**:
```bash
MODEL=auto                                  # Global fallback
MODEL_TRIAGE=openai/gpt-4o-mini             # Triage stage
MODEL_PLANNING=anthropic/claude-3-5-sonnet-20241022
MODEL_CODING=anthropic/claude-3-5-sonnet-20241022
MODEL_REVIEW=openai/gpt-4o                  # Review stage
# If MODEL_* is missing, stage routing falls back to MODEL
```

**Temporal Configuration**:
```bash
TEMPORAL_AGENT_ACTIVITY_TIMEOUT_MS=600000   # Activity timeout (10 minutes)
TEMPORAL_AGENT_PROCESS_TIMEOUT_MS=600000    # Process timeout (10 minutes)
```

**Feature Flags**:
```bash
ENABLE_SUBAGENTS=true                       # Enable subagent feature
SUBAGENT_COMPLEXITY_THRESHOLD=5              # Complexity threshold for subagents
METRICS_ENABLED=true                         # Enable metrics collection
```

**Learning Loop**:
```bash
EMBEDDING_MODEL=BGESmallEN                  # Embedding model for semantic search
LEARNING_PATTERN_THRESHOLD=3                # Task pattern threshold for auto-skills
LEARNING_RULE_THRESHOLD=3                   # Review feedback threshold for auto-rules
```

**Snapshot Cleanup** (Optional):
```bash
SNAPSHOT_RETENTION_DAYS=7                    # Keep snapshots for 7 days
SNAPSHOT_KEEP_LATEST=3                       # Always keep 3 latest snapshots
SNAPSHOT_CLEAN_AGENT_WORKSPACES=true         # Clean agent workspaces
```

### Project Configuration

Each project has `.opencode/config.json`:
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

---

## Common Workflows / سير العمل الشائعة

### Workflow 1: Complete Project Setup

```bash
# 1. Initialize project
npm run init

# 2. Start Temporal worker (in separate terminal)
npm run worker

# 3. Sync from GitHub
npm run cli sync now --workspace ./workspaces/my-project

# 4. View tasks
npm run cli task list --workspace ./workspaces/my-project

# 5. Start working on a task
npm run cli task start <task-id> --workspace ./workspaces/my-project

# 6. Monitor in Temporal UI
# Open http://localhost:8080
```

### Workflow 2: Daily Development Routine

```bash
# Morning: Sync latest tasks
npm run cli sync now --workspace ./workspaces/my-project

# Check what's ready
npm run cli task list --workspace ./workspaces/my-project --state ready

# Start a task
npm run cli task start <task-id> --workspace ./workspaces/my-project

# Monitor progress
npm run cli task list --workspace ./workspaces/my-project --state in_progress

# Check Temporal UI for workflow status
# http://localhost:8080
```

### Workflow 3: Adding a New Feature

```bash
# 1. Create task in GitHub Project (or sync)
npm run cli sync now --workspace ./workspaces/my-project

# 2. View task
npm run cli task show <task-id> --workspace ./workspaces/my-project

# 3. Assign to appropriate agent
npm run cli task assign <task-id> backend --workspace ./workspaces/my-project

# 4. Start task
npm run cli task start <task-id> --workspace ./workspaces/my-project

# 5. Monitor in Temporal UI
# 6. Review results when complete
# 7. Move to testing
npm run cli task move <task-id> testing --workspace ./workspaces/my-project

# 8. After QA, mark done
npm run cli task move <task-id> done --workspace ./workspaces/my-project
```

### Workflow 4: Multi-Agent Coordination

```bash
# 1. Create complex task requiring multiple agents
# 2. Orchestrator will automatically coordinate

# Monitor coordination in Temporal UI
# View agent coordination workflow

# Check knowledge base for shared context
npm run cli kb list --workspace ./workspaces/my-project
```

---

## Troubleshooting / حل المشاكل

### Issue 1: Temporal Not Running

**Symptoms**: Workflows fail, worker can't connect

**Solution**:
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

### Issue 2: GitHub CLI Not Authenticated

**Symptoms**: Sync fails, authentication errors

**Solution**:
```bash
# Check authentication status
gh auth status

# Login if needed
gh auth login

# Verify token
gh api user
```

### Issue 3: Agent Command Not Found

**Symptoms**: Agent execution fails, "command not found"

**Solution**:
```bash
# Check if agent exists
which agent

# If not found, set environment variable
export AGENT_CMD=/home/github/.local/bin/agent

# Or add to .env file
echo "AGENT_CMD=/home/github/.local/bin/agent" >> .env
```

### Issue 4: Project Not Found

**Symptoms**: "Project not found" errors

**Solution**:
```bash
# Verify workspace path
ls -la ./workspaces/my-project/.opencode/

# Check database exists
ls -la ./workspaces/my-project/.opencode/database.db

# Verify config exists
cat ./workspaces/my-project/.opencode/config.json
```

### Issue 5: Sync Errors

**Symptoms**: GitHub sync fails, tasks not syncing

**Solution**:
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

### Issue 6: Worker Not Processing Tasks

**Symptoms**: Tasks stuck, workflows not executing

**Solution**:
```bash
# Check if worker is running
ps aux | grep "npm run worker"

# Restart worker
# Stop current worker (Ctrl+C)
npm run worker

# Check Temporal connection
npm run cli system status

# Verify workflows in Temporal UI
# http://localhost:8080
```

### Issue 7: Database Errors

**Symptoms**: Database locked, SQL errors

**Solution**:
```bash
# Check database file permissions
ls -la ./workspaces/my-project/.opencode/database.db

# Backup database
cp ./workspaces/my-project/.opencode/database.db ./workspaces/my-project/.opencode/database.db.backup

# Run migrations if needed
npm run migrate

# Check for database locks
# Close any other processes accessing the database
```

### Getting Help

```bash
# System status (comprehensive check)
npm run cli system status

# View logs
npm run cli system logs

# Check configuration
npm run cli system config
```

---

## Best Practices / أفضل الممارسات

### 1. Workspace Management

- ✅ **Always use workspace paths** - Don't modify original repositories
- ✅ **Keep workspaces organized** - Use consistent naming
- ✅ **Backup databases** - Periodically backup `.opencode/database.db`
- ✅ **Clean snapshots** - Use snapshot cleanup to manage disk space

### 2. Task Management

- ✅ **Clear task descriptions** - Write detailed task descriptions in GitHub
- ✅ **Use proper states** - Follow the task lifecycle correctly
- ✅ **Check dependencies** - Verify task dependencies before starting
- ✅ **Review before marking done** - Always review agent work

### 3. Agent Usage

- ✅ **Enable only needed agents** - Disable unused agents
- ✅ **Monitor agent performance** - Check metrics regularly
- ✅ **Review agent configurations** - Ensure agents match your project
- ✅ **Use skills** - Create skills for common patterns

### 4. GitHub Integration

- ✅ **Regular syncs** - Sync from GitHub regularly
- ✅ **Use webhooks** - Set up webhooks for automatic syncing
- ✅ **Keep Project ID updated** - Ensure GitHub Project ID is correct
- ✅ **Review synced tasks** - Verify tasks sync correctly

### 5. Monitoring

- ✅ **Monitor Temporal UI** - Check workflow status regularly
- ✅ **Review metrics** - Track agent and task metrics
- ✅ **Check logs** - Review system logs for errors
- ✅ **Watch worker status** - Ensure worker is always running

### 6. Development

- ✅ **Test in snapshots** - Agents work in isolated snapshots
- ✅ **Review generated code** - Always review agent-generated code
- ✅ **Use knowledge base** - Document important information
- ✅ **Create skills** - Build reusable skills for your project

### 7. Security

- ✅ **Protect tokens** - Never commit `.env` file
- ✅ **Use webhook secrets** - Always use webhook secrets
- ✅ **Limit permissions** - Use minimal GitHub token permissions
- ✅ **Isolate workspaces** - Keep workspaces separate

---

## Examples / أمثلة

### Example 1: Complete Setup and First Task

```bash
# 1. Setup
npm install
npm run temporal:setup
cp .env.example .env
# Edit .env with your tokens

# 2. Initialize project
npm run init
# Enter: my-app, github/my-app, ./workspaces/my-app

# 3. Start worker (terminal 2)
npm run worker

# 4. Sync tasks
npm run cli sync now --workspace ./workspaces/my-app

# 5. View tasks
npm run cli task list --workspace ./workspaces/my-app

# 6. Start first task
npm run cli task start <task-id> --workspace ./workspaces/my-app

# 7. Monitor
# Open http://localhost:8080
```

### Example 2: Creating and Using a Skill

```bash
# 1. Create skill directory
mkdir -p ./workspaces/my-project/.opencode/skills

# 2. Create skill file
cat > ./workspaces/my-project/.opencode/skills/api-test.md << 'EOF'
# API Testing Skill

## Description
Standard approach for testing REST APIs

## Instructions
1. Create test file in tests/api/
2. Use Jest for testing
3. Test all endpoints
4. Include error cases

## Commands
- `npm test`: Run all tests
- `npm test -- tests/api`: Run API tests only
EOF

# 3. Verify skill
npm run cli skill list --workspace ./workspaces/my-project

# 4. Agents will automatically use this skill
```

### Example 3: Multi-Agent Workflow

```bash
# 1. Create complex task in GitHub Project
# Task: "Build user authentication system"

# 2. Sync
npm run cli sync now --workspace ./workspaces/my-project

# 3. Orchestrator will automatically:
#    - Break down into subtasks
#    - Assign backend tasks to backend agent
#    - Assign frontend tasks to frontend agent
#    - Assign testing to QA agent

# 4. Monitor coordination
# Open Temporal UI: http://localhost:8080
# View "Agent Coordination Workflow"

# 5. Check knowledge base for shared context
npm run cli kb list --workspace ./workspaces/my-project
```

---

## Additional Resources / موارد إضافية

- **README.md**: Project overview and quick start
- **docs/WEBHOOK_COMMANDS.md**: Full webhook command reference
- **docs/LEARNING_LOOP_GUIDE.md**: Learning loop system guide
- **docs/PR_REVIEW_GUIDE.md**: PR review workflow guide
- **docs/BUILD_AND_FIX_GUIDE.md**: Build-and-fix workflow guide
- **docs/DEVELOPER_GUIDE.md**: Developer documentation
- **docs/ARCHITECTURE.md**: System architecture
- **docs/API_REFERENCE.md**: API documentation
- **Temporal UI**: http://localhost:8080

---

## Support / الدعم

For issues and questions:
1. Check this user guide
2. Review troubleshooting section
3. Check system logs: `npm run cli system logs`
4. Open an issue on GitHub

---

*Last Updated: February 2026*
*For the latest updates, check the repository*
