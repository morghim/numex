# Architecture Documentation / توثيق البنية المعمارية
# OpenCode GitHub Bridge

## System Architecture / بنية النظام

### High-Level Overview / نظرة عامة عالية المستوى

```
┌─────────────────────────────────────────────────────────┐
│                    GitHub Projects                      │
│              (Source of Truth)                         │
└─────────────────────────────────────────────────────────┘
                        ↕ Sync
┌─────────────────────────────────────────────────────────┐
│              OpenCode GitHub Bridge                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐│
│  │   CLI Layer  │  │  Webhook API  │  │  Temporal    ││
│  └──────────────┘  └──────────────┘  └──────────────┘│
│         ↓                ↓                  ↓          │
│  ┌──────────────────────────────────────────────────┐  │
│  │           Services Layer                        │  │
│  │  Project | Task | Agent | Sync | Knowledge     │  │
│  └──────────────────────────────────────────────────┘  │
│         ↓                ↓                  ↓          │
│  ┌──────────────────────────────────────────────────┐  │
│  │        Repository Layer                         │  │
│  │  Project | Agent | Task | Session | KB         │  │
│  └──────────────────────────────────────────────────┘  │
│                        ↓                                │
│  ┌──────────────────────────────────────────────────┐  │
│  │         Database Layer (SQLite)                  │  │
│  │  Per-project databases in .opencode/            │  │
│  └──────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│              Agent System                               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐            │
│  │ Backend │  │ Frontend │  │   QA     │  ...        │
│  │  Agent  │  │  Agent   │  │  Agent   │            │
│  └──────────┘  └──────────┘  └──────────┘            │
│       ↕              ↕              ↕                 │
│  ┌──────────────────────────────────────┐            │
│  │      Knowledge Base                  │            │
│  │  (Shared Context)                    │            │
│  └──────────────────────────────────────┘            │
└─────────────────────────────────────────────────────────┘
```

---

## Component Details / تفاصيل المكونات

### 1. CLI Layer / طبقة CLI

**Purpose:** Command-line interface for system management

**Components:**
- Commander.js for command parsing
- Inquirer for interactive prompts
- Output formatters
- Input validators

**Commands:**
- Project management
- Task management
- Agent management
- Sync operations
- Workflow management
- Knowledge Base operations
- System management

### 2. Services Layer / طبقة الخدمات

**Purpose:** Business logic and orchestration

**Services:**
- `ProjectService` - Project CRUD and management
- `TaskService` - Task lifecycle management
- `AgentService` - Agent matching and management
- `KnowledgeBaseService` - Knowledge sharing
- `SyncService` - GitHub synchronization
- `CodebaseAnalysisService` - Codebase analysis
- `AgentSetupService` - Agent configuration
- `CursorAgentService` - Cursor CLI wrapper

### 3. Repository Layer / طبقة المستودع

**Purpose:** Data access abstraction

**Repositories:**
- `ProjectRepository` - Project data access
- `AgentRepository` - Agent data access
- `TaskRepository` - Task data access
- `SessionRepository` - Session data access
- `KnowledgeBaseRepository` - Knowledge Base access

**Pattern:** Repository Pattern
- Abstracts database operations
- Type-safe queries
- Transaction support

### 4. Database Layer / طبقة قاعدة البيانات

**Purpose:** Data persistence

**Technology:** SQLite (better-sqlite3)

**Structure:**
- One database per project
- Located in `.opencode/database.db`
- Migrations for schema changes
- WAL mode for concurrency

### 5. Temporal Layer / طبقة Temporal

**Purpose:** Workflow orchestration

**Components:**
- **Activities** - Side effects and I/O
- **Workflows** - Orchestration logic
- **Workers** - Execute workflows and activities

**Workflows:**
- Task Lifecycle - State management
- GitHub Sync - Synchronization
- Agent Coordination - Multi-agent work
- Dependency Resolution - Dependency handling

### 6. Agent System / نظام الوكلاء

**Purpose:** AI agent management

**Components:**
- Agent configurations (stored in DB)
- Agent matching algorithm
- Cursor CLI integration
- Knowledge sharing

**Agent Types:**
- Orchestrator
- Backend
- Frontend
- QA
- DevOps
- Generic

---

## Data Flow / تدفق البيانات

### Task Creation Flow

```
GitHub Project Item Created
    ↓
Sync Service (detects new item)
    ↓
Task Repository (creates task)
    ↓
Task Service (validates and processes)
    ↓
Orchestrator (analyzes and assigns)
    ↓
Agent Service (matches agent)
    ↓
Agent Coordination Workflow
    ↓
Agent Activity (spawns Cursor CLI)
    ↓
Agent works in snapshot workspace
    ↓
Results stored in Knowledge Base
    ↓
Task state updated
    ↓
Sync Service (updates GitHub)
```

### Agent Coordination Flow

```
Task Ready
    ↓
Agent Matching
    ↓
Workspace Snapshot Created
    ↓
Knowledge Base Context Retrieved
    ↓
Agent Prompt Built
    ↓
Agent Spawned (Cursor CLI)
    ↓
Agent Executes
    ↓
Results Collected
    ↓
Knowledge Base Updated
    ↓
Task State Updated
    ↓
GitHub Synced
```

---

## Design Patterns / أنماط التصميم

### 1. Repository Pattern

**Why:** Separates data access from business logic

**Implementation:**
- Repository classes for each entity
- Type-safe database operations
- Easy to test and mock

### 2. Service Layer Pattern

**Why:** Encapsulates business logic

**Implementation:**
- Services use repositories
- Services handle business rules
- Services coordinate between components

### 3. Dependency Injection

**Why:** Loose coupling, testability

**Implementation:**
- Services receive dependencies
- Repositories receive database manager
- Easy to mock for testing

### 4. Workflow Pattern (Temporal)

**Why:** Reliable orchestration

**Implementation:**
- Workflows are deterministic
- Activities handle side effects
- Automatic retries and error handling

---

## Security Architecture / بنية الأمان

### Isolation Layers

1. **Workspace Isolation**
   - Each task gets own snapshot
   - Agents can't modify original repo
   - Snapshots in separate directory

2. **Project Isolation**
   - Separate databases per project
   - No cross-project data access
   - Independent configurations

3. **Agent Isolation**
   - Agents work in isolated workspaces
   - Limited file access
   - Process isolation

### Security Measures

- ✅ Input validation (Zod schemas)
- ✅ SQL injection prevention (prepared statements)
- ✅ Path traversal prevention (path validation)
- ✅ Workspace isolation (snapshots)
- ✅ Error message sanitization

---

## Scalability / قابلية التوسع

### Current Limitations

- Single server deployment
- SQLite (file-based)
- Single Temporal namespace (can be per-project)

### Future Scalability

1. **Database**
   - Migrate to PostgreSQL for multi-server
   - Connection pooling
   - Read replicas

2. **Temporal**
   - Multiple workers
   - Distributed execution
   - Namespace per project

3. **Agents**
   - Agent pool
   - Load balancing
   - Horizontal scaling

---

## Performance Considerations / اعتبارات الأداء

### Optimization Strategies

1. **Database**
   - Indexes on frequently queried columns
   - WAL mode for concurrency
   - Prepared statements

2. **Temporal**
   - Activity timeouts
   - Workflow timeouts
   - Efficient activity design

3. **File Operations**
   - rsync for efficient copying
   - Incremental snapshots (future)
   - Cleanup old snapshots

---

## Error Handling / معالجة الأخطاء

### Error Strategy

1. **Custom Error Classes**
   - `ProjectNotFoundError`
   - `TaskValidationError`
   - `AgentError`

2. **Error Propagation**
   - Services throw errors
   - CLI catches and displays
   - Temporal handles retries

3. **Error Logging**
   - Structured logging
   - Error context
   - Stack traces

---

## Testing Strategy / استراتيجية الاختبار

### Test Levels

1. **Unit Tests**
   - Services
   - Repositories
   - Utilities

2. **Integration Tests**
   - Service interactions
   - Database operations
   - Temporal workflows

3. **E2E Tests**
   - Full workflows
   - CLI commands
   - GitHub integration

---

*For more details, see code comments and JSDoc documentation*
