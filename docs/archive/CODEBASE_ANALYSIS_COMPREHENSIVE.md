# OpenCode GitHub Bridge - Comprehensive Codebase Analysis
# تحليل شامل لقاعدة الكود - OpenCode GitHub Bridge

**Generated:** 2024-12-XX  
**Language:** TypeScript/Node.js  
**Type:** AI Development Platform Bridge

---

## Executive Summary / الملخص التنفيذي

### English
The OpenCode GitHub Bridge is a sophisticated TypeScript-based platform that bridges GitHub Projects with specialized AI agents (via Cursor/OpenCode). It provides automated task management, code generation, PR reviews, and intelligent project coordination using Temporal workflows, SQLite databases, and a comprehensive CLI interface.

### Arabic
OpenCode GitHub Bridge هو منصة متقدمة مبنية على TypeScript تربط GitHub Projects بوكلاء AI متخصصين (عبر Cursor/OpenCode). توفر إدارة المهام تلقائياً وإنشاء الكود ومراجعة PRs وتنسيق المشاريع الذكية باستخدام Temporal workflows وقواعد بيانات SQLite وواجهة CLI شاملة.

---

## Project Overview / نظرة عامة على المشروع

### Purpose / الغرض
1. **Multi-Project Management** - Manage multiple GitHub projects independently
2. **AI Agent Orchestration** - Coordinate specialized AI agents (Backend, Frontend, QA, DevOps)
3. **GitHub Integration** - Bidirectional sync with GitHub Projects
4. **Workflow Automation** - Temporal-based workflow orchestration
5. **Knowledge Sharing** - Agents share context through knowledge base
6. **Webhook Processing** - Handle GitHub webhooks for automated responses

### Technology Stack / التقنيات المستخدمة

#### Core Technologies
- **Language**: TypeScript (ES Modules, ES2022 target)
- **Runtime**: Node.js 18+ (with Bun support)
- **Package Managers**: npm, yarn, bun (multiple lock files)
- **Build Tool**: TypeScript compiler (tsc)

#### Key Dependencies
- **GitHub Integration**:
  - `@octokit/rest` - GitHub REST API
  - `@octokit/graphql` - GitHub GraphQL API
  - `@octokit/webhooks-types` - Webhook type definitions
  - `@actions/github` - GitHub Actions context
  - `@actions/core` - GitHub Actions utilities

- **AI/Agent Integration**:
  - `@opencode-ai/sdk` - OpenCode SDK
  - Cursor CLI (`agent` command) - Agent execution

- **Workflow Orchestration**:
  - `@temporalio/client` - Temporal client
  - `@temporalio/worker` - Temporal worker
  - `@temporalio/workflow` - Workflow definitions
  - `@temporalio/activity` - Activity definitions

- **Database**:
  - `better-sqlite3` - SQLite database (per project)

- **CLI Framework**:
  - `commander` - CLI command framework
  - `inquirer` - Interactive prompts

- **Web Framework**:
  - `express` - Webhook server

- **Utilities**:
  - `winston` - Logging
  - `zod` - Schema validation
  - `fs-extra` - File system utilities
  - `date-fns` - Date manipulation
  - `p-retry` - Retry logic
  - `bottleneck` - Rate limiting
  - `eventemitter2` - Event handling

#### Infrastructure
- **Temporal**: Docker Compose setup with PostgreSQL
- **Database**: SQLite (per project) + PostgreSQL (Temporal)
- **Containerization**: Docker Compose

---

## Architecture / البنية المعمارية

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    GitHub Projects                           │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       │ Webhooks / API
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              OpenCode GitHub Bridge                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │ Webhook      │  │ CLI          │  │ Temporal     │    │
│  │ Server       │  │ Interface    │  │ Workflows    │    │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘    │
│         │                  │                  │            │
│  ┌──────▼──────────────────▼──────────────────▼──────┐    │
│  │           Services Layer                          │    │
│  │  • Project Service  • Task Service               │    │
│  │  • Agent Service    • Sync Service               │    │
│  │  • Knowledge Base   • Cursor Agent               │    │
│  └──────┬──────────────────┬──────────────────┬─────┘    │
│         │                  │                  │            │
│  ┌──────▼──────────────────▼──────────────────▼──────┐    │
│  │           Repository Layer                         │    │
│  │  • Project Repo  • Task Repo  • Agent Repo       │    │
│  │  • KB Repo       • Session Repo                    │    │
│  └──────┬──────────────────┬──────────────────┬─────┘    │
│         │                  │                  │            │
│  ┌──────▼──────────────────▼──────────────────▼──────┐    │
│  │           Database Layer (SQLite per project)     │    │
│  └────────────────────────────────────────────────────┘    │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       │ Agent Commands
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              Cursor/OpenCode Agents                          │
│  • Backend Agent  • Frontend Agent                           │
│  • QA Agent       • DevOps Agent                             │
└─────────────────────────────────────────────────────────────┘
```

### Directory Structure / هيكل المجلدات

```
opencode-github-bridge/
├── src/                              # Source code
│   ├── cli/                          # CLI interface
│   │   ├── commands/                 # Command handlers
│   │   │   ├── project.commands.ts   # Project management
│   │   │   ├── task.commands.ts      # Task management
│   │   │   ├── agent.commands.ts     # Agent management
│   │   │   ├── sync.commands.ts      # Sync operations
│   │   │   ├── workflow.commands.ts   # Workflow management
│   │   │   ├── kb.commands.ts         # Knowledge base
│   │   │   └── system.commands.ts     # System commands
│   │   ├── utils/                    # CLI utilities
│   │   │   ├── output.ts             # Output formatting
│   │   │   ├── prompts.ts            # Interactive prompts
│   │   │   └── validators.ts         # Input validation
│   │   └── index.ts                  # CLI entry point
│   │
│   ├── config/                       # Configuration
│   │   ├── index.ts                  # Main config
│   │   ├── agent-defaults.config.ts  # Agent defaults
│   │   └── temporal.config.ts         # Temporal config
│   │
│   ├── database/                     # Database layer
│   │   ├── db.ts                     # Database manager
│   │   ├── migrations/               # Database migrations
│   │   │   └── 001_initial.sql       # Initial schema
│   │   └── repositories/              # Repository pattern
│   │       ├── project.repository.ts
│   │       ├── task.repository.ts
│   │       ├── agent.repository.ts
│   │       ├── knowledge-base.repository.ts
│   │       └── session.repository.ts
│   │
│   ├── services/                     # Business logic
│   │   ├── project.service.ts        # Project management
│   │   ├── task.service.ts           # Task lifecycle
│   │   ├── agent.service.ts          # Agent matching
│   │   ├── agent-setup.service.ts    # Agent configuration
│   │   ├── cursor-agent.service.ts   # Cursor agent execution
│   │   ├── codebase-analysis.service.ts # Codebase analysis
│   │   ├── sync.service.ts           # GitHub sync
│   │   ├── knowledge-base.service.ts # Knowledge base
│   │   ├── github-cli.service.ts     # GitHub CLI wrapper
│   │   ├── github.ts                 # GitHub API (legacy)
│   │   ├── pr-reviewer.ts            # PR review (legacy)
│   │   ├── session-manager.ts        # Session management (legacy)
│   │   ├── workspace-permissions.ts  # Permissions (legacy)
│   │   └── workspace-snapshot.ts     # Snapshots (legacy)
│   │
│   ├── temporal/                     # Temporal workflows
│   │   ├── activities/               # Temporal activities
│   │   │   ├── agent.activities.ts   # Agent operations
│   │   │   ├── github.activities.ts  # GitHub operations
│   │   │   ├── task.activities.ts    # Task operations
│   │   │   ├── file.activities.ts    # File operations
│   │   │   ├── knowledge-base.activities.ts
│   │   │   └── validation.activities.ts
│   │   ├── workflows/                # Temporal workflows
│   │   │   ├── github-sync.workflow.ts
│   │   │   ├── task-lifecycle.workflow.ts
│   │   │   ├── agent-coordination.workflow.ts
│   │   │   ├── dependency-resolution.workflow.ts
│   │   │   └── index.ts
│   │   ├── workers/                  # Temporal workers
│   │   │   └── main.worker.ts        # Main worker
│   │   └── client.ts                 # Temporal client
│   │
│   ├── types/                        # TypeScript types
│   │   └── index.ts                  # Shared types
│   │
│   ├── utils/                         # Utilities
│   │   ├── paths.ts                  # Path utilities
│   │   └── shell.ts                  # Shell execution
│   │
│   ├── webhook-server.ts             # Webhook server (legacy)
│   ├── webhook.ts                    # Webhook entry (legacy)
│   ├── index.ts                      # Main entry (Bun)
│   └── index.ts                      # Public API exports
│
├── scripts/                           # Utility scripts
│   ├── init.ts                       # Project initialization
│   ├── temporal-setup.sh             # Temporal setup
│   ├── install-service.sh            # Service installation
│   └── update-service.sh             # Service updates
│
├── services/                          # Systemd services
│   ├── opencode-bridge.service
│   ├── cursur-webhook.service
│   └── gh-webhook-forward.service
│
├── tests/                             # Test files
│   └── [various test scripts]
│
├── docs/                              # Documentation
│   └── [extensive documentation]
│
├── docker-compose.yml                  # Temporal setup
├── package.json                       # Dependencies
├── tsconfig.json                      # TypeScript config
└── README.md                          # Main documentation
```

---

## Core Components / المكونات الأساسية

### 1. CLI Interface (`src/cli/`)

**Purpose**: Command-line interface for managing projects, tasks, agents, and workflows

**Command Groups**:
- **Project Commands**: `project list|show|add|status`
- **Task Commands**: `task list|show|move|assign`
- **Agent Commands**: `agent list|show|enable|disable`
- **Sync Commands**: `sync status|now|setup`
- **Workflow Commands**: `workflow list|status|cancel`
- **Knowledge Base Commands**: `kb list|show|search`
- **System Commands**: `system status|logs|config`

**Features**:
- Interactive prompts using `inquirer`
- Formatted output (tables, JSON, colors)
- Input validation
- Error handling

### 2. Database Layer (`src/database/`)

**Architecture**: Repository pattern with SQLite (one database per project)

**Database Manager** (`db.ts`):
- Creates SQLite database per project
- Manages connections
- Runs migrations
- Enables WAL mode for concurrency
- Enables foreign keys

**Repositories**:
- `ProjectRepository` - Project CRUD
- `TaskRepository` - Task CRUD with state management
- `AgentRepository` - Agent configuration
- `KnowledgeBaseRepository` - Knowledge entries
- `SessionRepository` - Session tracking

**Database Location**: `.opencode/database.db` in each project workspace

**Migrations**: SQL files in `src/database/migrations/`

### 3. Services Layer (`src/services/`)

#### Project Service (`project.service.ts`)
- Creates projects with database initialization
- Analyzes codebase automatically
- Sets up agents based on detected patterns
- Manages project configuration

#### Task Service (`task.service.ts`)
- Task lifecycle management (BACKLOG → READY → IN_PROGRESS → TESTING → DONE)
- Task assignment to agents
- Dependency resolution
- State transitions

#### Agent Service (`agent.service.ts`)
- Agent matching based on task requirements
- Agent capabilities and specializations
- File pattern matching
- Agent selection logic

#### Cursor Agent Service (`cursor-agent.service.ts`)
- Spawns Cursor agent processes
- Captures agent output streams
- Manages agent sessions
- Handles agent responses

#### Sync Service (`sync.service.ts`)
- Syncs tasks from GitHub Projects
- Bidirectional sync (GitHub ↔ Local)
- Conflict resolution
- Sync state tracking

#### Knowledge Base Service (`knowledge-base.service.ts`)
- Stores and retrieves knowledge entries
- Agent knowledge sharing
- Search functionality
- Type-based organization

#### Codebase Analysis Service (`codebase-analysis.service.ts`)
- Analyzes project structure
- Detects technology stack
- Identifies patterns
- Suggests agent configurations

#### Agent Setup Service (`agent-setup.service.ts`)
- Configures agents based on analysis
- Sets up agent capabilities
- Configures prompts and validation

### 4. Temporal Workflows (`src/temporal/`)

**Purpose**: Orchestrate long-running, reliable workflows

#### Workflows:
1. **GitHub Sync Workflow** (`github-sync.workflow.ts`)
   - Periodic sync from GitHub Projects
   - One-time sync option
   - Error handling and retries

2. **Task Lifecycle Workflow** (`task-lifecycle.workflow.ts`)
   - Manages task state transitions
   - Coordinates agent assignments
   - Handles task completion

3. **Agent Coordination Workflow** (`agent-coordination.workflow.ts`)
   - Coordinates multiple agents
   - Manages agent communication
   - Handles agent responses

4. **Dependency Resolution Workflow** (`dependency-resolution.workflow.ts`)
   - Resolves task dependencies
   - Orders task execution
   - Handles blocked tasks

#### Activities:
- `agent.activities.ts` - Agent operations
- `github.activities.ts` - GitHub API calls
- `task.activities.ts` - Task operations
- `file.activities.ts` - File operations
- `knowledge-base.activities.ts` - KB operations
- `validation.activities.ts` - Validation logic

#### Worker:
- `main.worker.ts` - Registers workflows and activities

### 5. Configuration (`src/config/`)

**Main Config** (`index.ts`):
- Environment variable management
- Model configuration parsing
- Share configuration
- Default values

**Agent Defaults** (`agent-defaults.config.ts`):
- Default agent configurations
- Agent type definitions
- Capability mappings

**Temporal Config** (`temporal.config.ts`):
- Temporal connection settings
- Task queue configuration
- Namespace settings

### 6. Legacy Components (Webhook-based)

**Note**: The codebase contains both new (CLI + Temporal) and legacy (webhook) implementations.

#### Webhook Server (`webhook-server.ts`, `webhook.ts`)
- Handles GitHub webhooks
- Processes issue comments
- Creates PRs automatically
- Uses workspace snapshots for safety

#### Legacy Services:
- `session-manager.ts` - JSON-based session storage
- `workspace-snapshot.ts` - Snapshot creation
- `github.ts` - GitHub API wrapper
- `pr-reviewer.ts` - PR review logic

---

## Data Models / نماذج البيانات

### Project Model
```typescript
{
  id: string;
  name: string;
  githubRepo: string;
  githubProjectId: string | null;
  workspacePath: string;
  databasePath: string;
  snapshotsDir: string;
  sessionsFile: string;
  analysis: string; // JSON
  config: string; // JSON
  createdAt: string;
  updatedAt: string;
}
```

### Task Model
```typescript
{
  id: string;
  projectId: string;
  githubItemId: string | null;
  title: string;
  description: string | null;
  state: 'BACKLOG' | 'READY' | 'IN_PROGRESS' | 'TESTING' | 'DONE';
  assignedAgentId: string | null;
  labels: string[]; // JSON
  metadata: string; // JSON
  createdAt: string;
  updatedAt: string;
}
```

### Agent Model
```typescript
{
  id: string;
  projectId: string;
  type: 'orchestrator' | 'backend' | 'frontend' | 'qa' | 'devops';
  name: string;
  description: string;
  enabled: boolean;
  capabilities: string[]; // JSON
  specializations: string[]; // JSON
  filePatterns: string[]; // JSON
  fileMappings: Record<string, string>; // JSON
  labels: string[]; // JSON
  promptConfig: string; // JSON
  validationConfig: string; // JSON
  limitsConfig: string; // JSON
  createdAt: string;
  updatedAt: string;
}
```

### Knowledge Base Entry Model
```typescript
{
  id: string;
  projectId: string;
  type: 'api' | 'component' | 'test' | 'design' | 'other';
  title: string;
  content: string;
  tags: string[]; // JSON
  metadata: string; // JSON
  createdAt: string;
  updatedAt: string;
}
```

---

## Key Features / الميزات الرئيسية

### 1. Multi-Project Support
- Each project has isolated database
- Independent configuration
- Separate workspace snapshots
- Per-project agent setup

### 2. Automatic Codebase Analysis
- Detects project structure
- Identifies technology stack
- Suggests agent configurations
- Maps file patterns to agents

### 3. Specialized AI Agents
- **Orchestrator**: Coordinates tasks and workflows
- **Backend**: API and server-side development
- **Frontend**: UI and client-side development
- **QA**: Testing and quality assurance
- **DevOps**: CI/CD and infrastructure

### 4. Task Lifecycle Management
```
BACKLOG → READY → IN_PROGRESS → TESTING → DONE
```
- State transitions
- Dependency resolution
- Agent assignment
- GitHub Projects sync

### 5. Temporal Workflow Orchestration
- Reliable workflow execution
- Retry mechanisms
- Long-running processes
- Activity coordination

### 6. Knowledge Sharing
- Agents share context
- API contracts
- Component specifications
- Test results
- Design decisions

### 7. GitHub Integration
- Bidirectional sync with GitHub Projects
- Webhook processing
- PR creation
- Issue management
- Comment handling

### 8. Workspace Protection (Legacy)
- Snapshot workspaces
- Original repo never modified
- Safe agent execution
- Multiple verification checks

---

## Data Flow / تدفق البيانات

### Project Initialization Flow
```
User runs: npm run init
    ↓
init.ts: Interactive prompts
    ↓
Codebase Analysis: Analyzes project structure
    ↓
Agent Setup: Configures agents based on analysis
    ↓
Database Creation: Creates SQLite database
    ↓
Migrations: Runs database migrations
    ↓
Project Created: Saves to database
```

### Task Sync Flow
```
GitHub Projects (new task)
    ↓
Sync Service: Detects new task
    ↓
GitHub Sync Workflow: Temporal workflow
    ↓
GitHub Activity: Fetches task data
    ↓
Task Repository: Creates/updates task
    ↓
Task Service: Assigns to agent
    ↓
Agent Coordination Workflow: Coordinates agent
```

### Agent Execution Flow
```
Task assigned to agent
    ↓
Agent Service: Selects appropriate agent
    ↓
Cursor Agent Service: Spawns agent process
    ↓
Agent processes task in workspace
    ↓
Response captured
    ↓
Task Service: Updates task state
    ↓
Knowledge Base: Stores learnings
    ↓
GitHub Sync: Updates GitHub Projects
```

---

## Configuration / التكوين

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `8081` | Webhook server port |
| `WORKSPACE_PATH` | - | Project workspace path |
| `MODEL` | (required) | AI model (format: `provider/model`) |
| `AGENT_CMD` | `/home/github/.local/bin/agent` | Agent executable path |
| `AGENT` | (optional) | Agent name to use |
| `SHARE` | (optional) | Share sessions (`true`/`false`) |
| `TEMPORAL_ADDRESS` | `localhost:7233` | Temporal server address |
| `TEMPORAL_NAMESPACE` | `default` | Temporal namespace |
| `TEMPORAL_TASK_QUEUE` | `opencode-tasks` | Temporal task queue |

### Project Configuration

Each project stores configuration in `.opencode/config.json`:
- Project metadata
- GitHub Project ID
- Agent configurations
- Codebase analysis results

---

## Deployment / النشر

### Development Setup
```bash
# Install dependencies
npm install

# Setup Temporal
npm run temporal:setup

# Start Temporal worker (separate terminal)
npm run worker

# Initialize project
npm run init

# Use CLI
npm run cli <command>
```

### Production Setup

#### Systemd Services
- `opencode-bridge.service` - Main service
- `cursur-webhook.service` - Webhook service (legacy)
- `gh-webhook-forward.service` - Webhook forwarder

#### Installation
```bash
# Install service
sudo bash scripts/install-service.sh

# Start service
sudo systemctl start opencode-bridge
```

### Docker Compose (Temporal)
```bash
# Start Temporal
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f temporal
```

---

## Testing / الاختبار

### Test Files
- `tests/test_webhook.sh` - Webhook testing
- `tests/test_opencode_*.js` - OpenCode SDK tests
- `tests/test_chat_with_model.js` - Model tests
- `tests/run_all_tests.sh` - Test runner

### Test Coverage
- Unit tests: Limited
- Integration tests: Manual
- E2E tests: Script-based

**Note**: Testing infrastructure needs improvement.

---

## Security Considerations / اعتبارات الأمان

### Current Security Measures
1. ✅ **Workspace Isolation** - Snapshots protect original repos
2. ✅ **Database Isolation** - Per-project databases
3. ✅ **Input Validation** - CLI validators
4. ✅ **Bot Loop Prevention** - Detects bot comments
5. ✅ **Permission Checks** - GitHub permission validation

### Potential Concerns
1. **GitHub Token Storage** - Environment variables (consider secrets management)
2. **File System Access** - Agent has access to workspace
3. **Command Injection** - Shell commands with user input
4. **Session Data** - JSON files with session data

---

## Code Quality / جودة الكود

### Strengths
1. ✅ **Modular Architecture** - Clean separation of concerns
2. ✅ **Type Safety** - TypeScript throughout
3. ✅ **Repository Pattern** - Clean data access
4. ✅ **Service Pattern** - Business logic encapsulation
5. ✅ **Error Handling** - Try-catch blocks
6. ✅ **Documentation** - Extensive docs

### Areas for Improvement
1. **Testing** - Add unit and integration tests
2. **Logging** - Structured logging (JSON)
3. **Error Messages** - More descriptive errors
4. **Type Coverage** - Reduce `any` types
5. **Code Duplication** - Extract common patterns
6. **Legacy Code** - Migrate webhook code to new architecture

---

## Performance Considerations / اعتبارات الأداء

### Current Performance
1. **Database**: SQLite with WAL mode (good for single project)
2. **Snapshots**: Uses `rsync` (can be slow for large repos)
3. **Agent Spawning**: New process per request
4. **GitHub API**: Uses `gh` CLI (synchronous)

### Optimization Opportunities
1. **Snapshot Management** - Cleanup old snapshots
2. **Caching** - Cache GitHub API responses
3. **Async Operations** - More async/await
4. **Connection Pooling** - If agent supports it
5. **Database Migration** - Consider PostgreSQL for multi-project

---

## Known Issues / المشاكل المعروفة

Based on documentation:
1. **Empty Response Issue** - Agent sometimes returns empty responses
2. **Webhook Fixes** - Various webhook handling fixes applied
3. **Service Updates** - Systemd service configuration updates
4. **Legacy Code** - Mix of new and legacy implementations

---

## Future Enhancements / التحسينات المستقبلية

### Suggested Improvements
1. **Database Migration** - PostgreSQL for multi-project scalability
2. **Webhook Queue** - Queue system for webhook processing
3. **Monitoring** - Prometheus metrics, health checks
4. **Agent Pooling** - Reuse agent connections
5. **Snapshot Cleanup** - Automatic cleanup of old snapshots
6. **Advanced PR Review** - More detailed reviews
7. **Testing Infrastructure** - Comprehensive test suite
8. **Legacy Migration** - Complete migration to new architecture

---

## Quick Reference / مرجع سريع

### Key Commands
```bash
# Project management
npm run cli project list
npm run cli project add <name> <repo> <path>

# Task management
npm run cli task list --workspace <path>
npm run cli task move <id> <state>

# Agent management
npm run cli agent list --workspace <path>
npm run cli agent enable <id>

# Sync
npm run cli sync now --workspace <path>

# System
npm run cli system status
```

### Key Files
- `src/cli/index.ts` - CLI entry point
- `src/services/project.service.ts` - Project management
- `src/temporal/workflows/` - Workflow definitions
- `src/database/repositories/` - Data access
- `src/services/cursor-agent.service.ts` - Agent execution

---

## Conclusion / الخلاصة

### English
The OpenCode GitHub Bridge is a well-architected platform that successfully bridges GitHub Projects with AI agents. It demonstrates good separation of concerns, type safety, and modern workflow orchestration. The codebase shows both new (CLI + Temporal) and legacy (webhook) implementations, suggesting an ongoing migration. Main areas for improvement include testing coverage, logging infrastructure, and completing the migration from legacy to new architecture.

### Arabic
OpenCode GitHub Bridge هو منصة مصممة بشكل جيد تربط GitHub Projects بوكلاء AI. تظهر قاعدة الكود فصل جيد للاهتمامات وأمان الأنواع وتنسيق سير العمل الحديث. تظهر قاعدة الكود كل من التنفيذات الجديدة (CLI + Temporal) والقديمة (webhook)، مما يشير إلى هجرة مستمرة. المجالات الرئيسية للتحسين تشمل تغطية الاختبارات وبنية السجلات وإكمال الهجرة من التنفيذ القديم إلى الجديد.

---

*Analysis generated: 2024-12-XX*  
*Based on codebase state as of latest commit*
