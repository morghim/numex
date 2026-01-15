# OpenCode GitHub Bridge - Codebase Analysis
# تحليل قاعدة الكود - OpenCode GitHub Bridge

## Executive Summary / الملخص التنفيذي

**English:**
The OpenCode GitHub Bridge is a TypeScript/Node.js service that acts as a middleware between GitHub webhooks and OpenCode/Cursor AI agents. It enables automated code generation, PR reviews, and issue handling through GitHub webhooks, while protecting the original repository by using workspace snapshots.

**Arabic:**
OpenCode GitHub Bridge هو خدمة TypeScript/Node.js تعمل كوسيط بين GitHub webhooks ووكلاء OpenCode/Cursor AI. تمكن من إنشاء الكود تلقائياً ومراجعة PRs ومعالجة القضايا من خلال GitHub webhooks، مع حماية المستودع الأصلي باستخدام لقطات مساحة العمل.

---

## Project Overview / نظرة عامة على المشروع

### Purpose / الغرض
- **Bridge GitHub webhooks to AI agents**: Receives GitHub events (issues, comments, PRs) and routes them to AI agents for processing
- **Protect original repository**: Uses workspace snapshots to ensure the original repo is never modified
- **Session management**: Maintains persistent sessions for ongoing conversations
- **Automated PR creation**: Intelligently creates pull requests when work is complete

### Technology Stack / التقنيات المستخدمة
- **Language**: TypeScript (ES Modules)
- **Runtime**: Node.js (with Bun support)
- **Framework**: Express.js for webhook server
- **Package Manager**: npm/yarn/bun (multiple lock files present)
- **Key Dependencies**:
  - `@octokit/rest` - GitHub API client
  - `@octokit/graphql` - GitHub GraphQL API
  - `@opencode-ai/sdk` - OpenCode SDK
  - `express` - Web server
  - `@actions/github` - GitHub Actions context

---

## Architecture / البنية المعمارية

### Directory Structure / هيكل المجلدات

```
opencode-github-bridge/
├── src/                          # Source code
│   ├── config/                   # Configuration management
│   │   └── index.ts              # Centralized config with env vars
│   ├── services/                 # Core business logic services
│   │   ├── agent.ts              # Agent process spawning & management
│   │   ├── github.ts             # GitHub API interactions
│   │   ├── pr-reviewer.ts        # PR review functionality
│   │   ├── session-manager.ts    # Session storage & retrieval
│   │   ├── workspace-permissions.ts # Workspace permission checks
│   │   └── workspace-snapshot.ts # Snapshot workspace creation
│   ├── types/                    # TypeScript type definitions
│   │   └── index.ts              # Shared types (Session, GitHub types)
│   ├── utils/                    # Utility functions
│   │   ├── paths.ts              # Path generation utilities
│   │   └── shell.ts              # Shell command execution
│   ├── webhook-server.ts         # Main Express webhook server
│   ├── webhook.ts                # Entry point for webhook server
│   └── index.ts                  # Public API exports
├── tests/                        # Test files
├── docs/                         # Documentation
├── scripts/                      # Utility scripts (service installation)
├── services/                     # Systemd service files
├── workspace-snapshots/          # Snapshot workspaces (gitignored)
├── index.ts                      # Alternative entry point (Bun)
├── package.json                  # Dependencies & scripts
└── README.md                     # Project documentation
```

### Design Patterns / أنماط التصميم

1. **Service Pattern**: Each major functionality is encapsulated in a service class
   - `SessionManager` - Session persistence
   - `WorkspaceSnapshotService` - Snapshot management
   - `AgentService` - Agent process management
   - `GitHubService` - GitHub API operations
   - `PRReviewerService` - PR review logic

2. **Singleton Pattern**: Services are exported as singleton instances
   ```typescript
   export const sessionManager = new SessionManager();
   export const agentService = new AgentService();
   ```

3. **Modular Architecture**: Clean separation of concerns
   - Config → Environment variables
   - Services → Business logic
   - Utils → Reusable functions
   - Types → Type definitions

---

## Core Components / المكونات الأساسية

### 1. Configuration Module (`src/config/index.ts`)

**Purpose**: Centralizes all environment variables and configuration

**Key Configurations**:
- `PORT` (default: 8081) - Webhook server port
- `WORKSPACE_PATH` - Original repository path
- `SNAPSHOTS_DIR` - Directory for snapshot workspaces
- `SESSIONS_FILE` - Path to sessions JSON file
- `AGENT_CMD` - Path to agent executable
- `MODEL` - AI model configuration (provider/model format)
- `SHARE` - Session sharing configuration

**Functions**:
- `getModelConfig()` - Parses MODEL env var into providerID/modelID
- `getShareConfig()` - Parses SHARE env var into boolean

### 2. Session Manager (`src/services/session-manager.ts`)

**Purpose**: Manages persistent session storage

**Key Features**:
- Stores session mappings in JSON file
- Maps `repo#issueNum` → `sessionId` + `snapshotWorkspacePath`
- Tracks creation and update timestamps
- Handles file I/O errors gracefully

**Methods**:
- `loadSessions()` - Load all sessions from JSON
- `saveSession()` - Save/update session for repo+issue
- `getSessionId()` - Get session ID for repo+issue
- `getSessionInfo()` - Get full session info
- `initialize()` - Ensure sessions file exists

**Data Structure**:
```typescript
{
  "owner/repo#123": {
    sessionId: "abc123...",
    repo: "owner/repo",
    issueNum: 123,
    snapshotWorkspacePath: "/path/to/snapshot",
    createdAt: "2024-01-01T00:00:00Z",
    lastUpdated: "2024-01-01T00:00:00Z"
  }
}
```

### 3. Workspace Snapshot Service (`src/services/workspace-snapshot.ts`)

**Purpose**: Creates and manages snapshot workspaces to protect original repo

**Key Features**:
- Creates full copies of repository (including .git)
- Uses `rsync` for efficient copying
- Preserves file permissions
- Supports temporary snapshots (renamed later with session ID)

**Methods**:
- `createTempSnapshot()` - Create snapshot before session ID is known
- `renameSnapshot()` - Rename temp snapshot with session ID
- `createSnapshot()` - Create snapshot with known session ID
- `cleanup()` - Remove snapshot workspace
- `verifyWorkspacePath()` - Check if original workspace exists

**Snapshot Naming**:
- Format: `{repo}_issue{num}_{sessionId}`
- Example: `owner_repo_issue123_abc12345`

**Critical Safety Features**:
- ✅ Verifies snapshot was created (checks file count)
- ✅ Ensures snapshot path ≠ original workspace path
- ✅ Uses `--workspace` flag to force agent to use snapshot
- ✅ Sets `cwd` and `PWD` environment variables

### 4. Agent Service (`src/services/agent.ts`)

**Purpose**: Spawns and manages AI agent processes

**Key Features**:
- Spawns agent processes with proper workspace isolation
- Captures session ID from agent output stream
- Collects agent responses (text from assistant messages)
- Handles timeouts and errors gracefully

**Methods**:
- `verifyAgent()` - Check if agent command exists
- `spawnAgent()` - Spawn agent and capture session ID
- `spawnAgentAndCollectResponse()` - Spawn agent and collect full response

**Agent Command Format**:
```bash
agent --workspace <snapshot-path> --print --output-format stream-json "<prompt>"
```

**Stream Event Types**:
- `assistant` - Assistant message with text content
- `error` - Error events
- Events with `session_id` field

**Safety Features**:
- ✅ Verifies workspace path exists before spawning
- ✅ Sets `cwd` to snapshot workspace
- ✅ Uses `--workspace` flag explicitly
- ✅ Sets `PWD` environment variable

### 5. GitHub Service (`src/services/github.ts`)

**Purpose**: Handles all GitHub API interactions

**Key Features**:
- Posts comments to issues and PRs
- Creates draft pull requests
- Checks for existing PRs
- Detects uncommitted changes
- Lists changed files

**Methods**:
- `postComment()` - Post comment to issue
- `postPRComment()` - Post comment to PR
- `postErrorComment()` - Post error message
- `getExistingPR()` - Check if PR already exists
- `hasUncommittedChanges()` - Check git status
- `getChangedFiles()` - List changed files
- `createDraftPullRequest()` - Create PR with commits
- `shouldCreatePR()` - Detect if PR should be created

**PR Creation Flow**:
1. Check if PR already exists
2. Check for uncommitted changes
3. Get changed files list
4. Create/checkout branch
5. Stage and commit changes
6. Push branch to remote
7. Create draft PR via `gh` CLI
8. Link PR to issue via comment

### 6. Webhook Server (`src/webhook-server.ts`)

**Purpose**: Main Express server handling GitHub webhook events

**Event Handlers**:

#### `handleIssueOpened()`
- Triggered when new issue is created
- Creates temporary snapshot workspace
- Spawns agent with issue title/body as prompt
- Saves session when session ID is received
- Posts comment with session info

#### `handleIssueComment()`
- Triggered when comment is added to issue
- Prevents infinite loops (skips bot comments)
- Handles explicit requests:
  - PR creation: `create pr`, `create pull request`
  - Review request: `review pr`
  - Feature implementation: `implement`, `add feature`
  - Bug fix: `fix bug`, `debug`
- Resumes existing session or creates new one
- Posts agent response as comment
- Intelligently creates PR if work is complete

#### `handlePullRequest()`
- Triggered on PR events (opened, synchronize)
- Performs PR review if requested
- Handles feature implementation requests
- Auto-fixes bugs if requested

#### `handlePRReview()`
- Handles PR review comments
- Processes review requests

**Routes**:
- `POST /github/event` - Main webhook endpoint
- `GET /health` - Health check endpoint
- `404` - Catch-all for unknown routes

**Security Features**:
- ✅ Bot comment detection (prevents loops)
- ✅ Own comment detection (skips agent-generated comments)
- ✅ Workspace isolation (snapshots)

### 7. PR Reviewer Service (`src/services/pr-reviewer.ts`)

**Purpose**: Reviews pull requests using AI

**Note**: File exists but implementation details not fully analyzed in this review.

---

## Data Flow / تدفق البيانات

### Issue Opened Flow / تدفق فتح القضية

```
GitHub Webhook (issue opened)
    ↓
webhook-server.ts: handleIssueOpened()
    ↓
workspace-snapshot.ts: createTempSnapshot()
    ↓ (creates copy of repo)
agent.ts: spawnAgent()
    ↓ (spawns agent process in snapshot)
Agent outputs session_id
    ↓
workspace-snapshot.ts: renameSnapshot()
    ↓ (renames with session ID)
session-manager.ts: saveSession()
    ↓ (saves to JSON file)
github.ts: postComment()
    ↓ (posts session info to issue)
```

### Comment Added Flow / تدفق إضافة تعليق

```
GitHub Webhook (comment added)
    ↓
webhook-server.ts: handleIssueComment()
    ↓ (checks for bot/own comments)
session-manager.ts: getSessionInfo()
    ↓ (retrieves session + snapshot path)
agent.ts: spawnAgentAndCollectResponse()
    ↓ (resumes session, collects response)
github.ts: postComment()
    ↓ (posts agent response)
github.ts: shouldCreatePR() + createDraftPullRequest()
    ↓ (if work complete, creates PR)
```

---

## Key Features / الميزات الرئيسية

### 1. Workspace Protection / حماية مساحة العمل

**Problem**: Agent could modify original repository
**Solution**: Always work in snapshot copies

**Implementation**:
- Snapshot created BEFORE agent spawns
- Agent spawned with `--workspace` flag pointing to snapshot
- `cwd` set to snapshot path
- `PWD` environment variable set to snapshot path
- Multiple verification checks ensure snapshot ≠ original

### 2. Session Persistence / استمرارية الجلسة

**Problem**: Need to maintain context across multiple comments
**Solution**: JSON-based session storage

**Implementation**:
- Sessions stored in `sessions.json`
- Key format: `repo#issueNum`
- Stores: sessionId, snapshot path, timestamps
- Session can be resumed with `--resume` flag

### 3. Intelligent PR Creation / إنشاء PR ذكي

**Problem**: When should PR be created?
**Solution**: Multiple triggers

**Triggers**:
- Explicit user request: "create pr", "create pull request"
- Agent response keywords: "done", "completed", "ready for review"
- Automatic detection of completion

**Process**:
1. Check for uncommitted changes
2. Create branch if needed
3. Commit changes
4. Push to remote
5. Create draft PR
6. Link to issue

### 4. Bot Loop Prevention / منع حلقات البوت

**Problem**: Agent responds to its own comments → infinite loop
**Solution**: Multiple detection mechanisms

**Detection**:
- User type check: `user.type === 'Bot'`
- Login pattern: `login.includes('[bot]')`
- Comment content: Contains session markers, "Agent Started", etc.

### 5. Error Handling / معالجة الأخطاء

**Approach**: Graceful degradation

**Features**:
- Try-catch blocks around critical operations
- Error comments posted to GitHub
- Logging for debugging
- Non-fatal errors don't crash server
- Cleanup on failures

---

## Dependencies / التبعيات

### Production Dependencies
- `@actions/core` - GitHub Actions core utilities
- `@actions/github` - GitHub Actions context
- `@octokit/graphql` - GitHub GraphQL API client
- `@octokit/rest` - GitHub REST API client
- `@octokit/webhooks-types` - TypeScript types for webhooks
- `@opencode-ai/sdk` - OpenCode SDK
- `express` - Web framework
- `node-fetch` - HTTP client
- `typescript` - TypeScript compiler

### Development Dependencies
- `ts-node` - TypeScript execution
- `tsx` - TypeScript execution (alternative)

### External Tools Required
- `gh` CLI - GitHub CLI (for PR creation, comments)
- `agent` - OpenCode/Cursor agent executable
- `rsync` - File copying (for snapshots)
- `git` - Version control

---

## Configuration / التكوين

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `8081` | Webhook server port |
| `WORKSPACE_PATH` | `/home/github/numrh-platform` | Original repository path |
| `SNAPSHOTS_DIR` | `./workspace-snapshots` | Snapshot directory |
| `SESSIONS_FILE` | `./sessions.json` | Sessions storage file |
| `AGENT_CMD` | `/home/github/.local/bin/agent` | Agent executable path |
| `MODEL` | (required) | AI model (format: `provider/model`) |
| `AGENT` | (optional) | Agent name to use |
| `SHARE` | (optional) | Share sessions (`true`/`false`) |
| `TOKEN` | (optional) | GitHub token (if not using app auth) |
| `OPENCODE_HOST` | `127.0.0.1` | OpenCode server host |
| `OPENCODE_PORT` | `4096` | OpenCode server port |

### Example `.env` File

```bash
PORT=8081
WORKSPACE_PATH=/home/github/my-repo
MODEL=anthropic/claude-3-5-sonnet-20241022
AGENT_CMD=/home/github/.local/bin/agent
SHARE=true
```

---

## Testing / الاختبار

### Test Files Location
- `tests/` directory contains various test scripts
- Test files use different approaches:
  - Direct API testing
  - Webhook simulation
  - SDK connection testing

### Test Scripts
- `test_webhook.sh` - Webhook endpoint testing
- `test_opencode_*.js` - OpenCode SDK tests
- `test_chat_with_model.js` - Model interaction tests
- `run_all_tests.sh` - Test runner

---

## Deployment / النشر

### Systemd Services
The project includes systemd service files:
- `services/cursur-webhook.service`
- `services/gh-webhook-forward.service`
- `services/opencode-bridge.service`

### Installation Scripts
- `scripts/install-service.sh` - Install systemd service
- `scripts/update-service.sh` - Update systemd service

### Running Modes

**Development**:
```bash
npm run dev          # Using Bun
npm run webhook:dev  # Using tsx with watch
```

**Production**:
```bash
npm start            # Using tsx
# Or via systemd:
sudo systemctl start cursur-webhook
```

---

## Security Considerations / اعتبارات الأمان

### Current Security Measures / الإجراءات الحالية

1. **Workspace Isolation** ✅
   - Snapshots prevent modification of original repo
   - Multiple verification checks

2. **Bot Loop Prevention** ✅
   - Detects bot comments
   - Skips own comments

3. **Permission Checks** ✅
   - Checks user permissions before operations
   - Validates GitHub token

### Potential Security Concerns / المخاوف المحتملة

1. **GitHub Token Storage**
   - Token stored in environment variables
   - Consider using secret management

2. **File System Access**
   - Agent has access to snapshot workspace
   - Consider sandboxing if needed

3. **Command Injection**
   - Uses shell commands with user input
   - Uses `escapeShell()` but should verify all inputs

4. **Session File**
   - JSON file with session data
   - Consider encryption for sensitive data

---

## Code Quality / جودة الكود

### Strengths / نقاط القوة

1. **Modular Architecture** ✅
   - Clean separation of concerns
   - Reusable services
   - Single responsibility principle

2. **Type Safety** ✅
   - TypeScript throughout
   - Well-defined types
   - Type exports for consumers

3. **Error Handling** ✅
   - Try-catch blocks
   - Graceful degradation
   - Error logging

4. **Documentation** ✅
   - JSDoc comments
   - README files
   - Inline comments

5. **Safety Features** ✅
   - Workspace protection
   - Bot loop prevention
   - Verification checks

### Areas for Improvement / مجالات التحسين

1. **Testing**
   - Add unit tests for services
   - Integration tests for webhook flow
   - Mock GitHub API calls

2. **Error Messages**
   - More descriptive error messages
   - User-friendly error formatting

3. **Logging**
   - Structured logging (JSON)
   - Log levels (debug, info, warn, error)
   - Log rotation

4. **Configuration Validation**
   - Validate all env vars on startup
   - Provide helpful error messages

5. **Code Duplication**
   - Some repeated patterns in webhook handlers
   - Could extract common logic

6. **Type Coverage**
   - Some `any` types still present
   - Could improve type safety

---

## Performance Considerations / اعتبارات الأداء

### Current Performance / الأداء الحالي

1. **Snapshot Creation**
   - Uses `rsync` for efficient copying
   - Could be slow for large repos
   - Consider incremental snapshots

2. **Agent Spawning**
   - Spawns new process per request
   - Could use connection pooling if agent supports it

3. **Session Storage**
   - JSON file I/O
   - Could use database for scalability

4. **GitHub API**
   - Uses `gh` CLI (synchronous)
   - Could use async API calls

### Optimization Opportunities / فرص التحسين

1. **Snapshot Management**
   - Cleanup old snapshots
   - Incremental snapshots
   - Compression

2. **Caching**
   - Cache GitHub API responses
   - Cache session lookups

3. **Async Operations**
   - More async/await usage
   - Parallel operations where possible

---

## Known Issues / المشاكل المعروفة

Based on documentation files in `docs/`:

1. **Empty Response Issue** (`docs/EMPTY_RESPONSE_ISSUE.md`)
   - Agent sometimes returns empty responses
   - Workaround implemented

2. **Webhook Fixes** (`docs/CURSUR_WEBHOOK_FIXES.md`)
   - Various webhook handling fixes applied

3. **Service Updates** (`docs/SERVICE_UPDATE.md`)
   - Systemd service configuration updates

---

## Future Enhancements / التحسينات المستقبلية

### Suggested Improvements / التحسينات المقترحة

1. **Database Integration**
   - Replace JSON file with database
   - Better querying and scalability

2. **Webhook Queue**
   - Queue system for webhook processing
   - Retry mechanism for failures

3. **Monitoring & Metrics**
   - Prometheus metrics
   - Health check improvements
   - Performance monitoring

4. **Multi-Repository Support**
   - Support multiple repositories
   - Per-repo configuration

5. **Advanced PR Review**
   - More detailed PR reviews
   - Code quality checks
   - Security scanning

6. **Agent Pooling**
   - Reuse agent connections
   - Connection pooling

7. **Snapshot Cleanup**
   - Automatic cleanup of old snapshots
   - Configurable retention policy

---

## Conclusion / الخلاصة

**English:**
The OpenCode GitHub Bridge is a well-architected service that successfully bridges GitHub webhooks with AI agents while maintaining safety through workspace snapshots. The codebase demonstrates good separation of concerns, type safety, and error handling. The main areas for improvement are testing coverage, logging infrastructure, and performance optimization for large repositories.

**Arabic:**
OpenCode GitHub Bridge هو خدمة مصممة بشكل جيد تربط GitHub webhooks بوكلاء AI مع الحفاظ على الأمان من خلال لقطات مساحة العمل. تظهر قاعدة الكود فصل جيد للاهتمامات، وأمان الأنواع، ومعالجة الأخطاء. المجالات الرئيسية للتحسين هي تغطية الاختبارات، وبنية السجلات، وتحسين الأداء للمستودعات الكبيرة.

---

## Quick Reference / مرجع سريع

### Key Files
- `src/webhook-server.ts` - Main webhook handler
- `src/services/agent.ts` - Agent management
- `src/services/github.ts` - GitHub operations
- `src/services/workspace-snapshot.ts` - Snapshot management
- `src/services/session-manager.ts` - Session storage

### Key Commands
```bash
# Development
npm run dev
npm run webhook:dev

# Production
npm start

# Service management
sudo systemctl start cursur-webhook
sudo systemctl status cursur-webhook
```

### Key Environment Variables
- `MODEL` - Required: AI model (e.g., `anthropic/claude-3-5-sonnet-20241022`)
- `WORKSPACE_PATH` - Original repository path
- `AGENT_CMD` - Path to agent executable
- `PORT` - Server port (default: 8081)

---

*Analysis generated on: 2024-01-XX*
*Last updated: Based on current codebase state*
