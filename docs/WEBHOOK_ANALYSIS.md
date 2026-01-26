# Webhook Files Analysis / تحليل ملفات Webhook

## Overview / نظرة عامة

This codebase contains multiple webhook implementations for integrating GitHub with OpenCode/Cursor agents. The main webhook file is `cursur-webhook.ts`.

يحتوي هذا المشروع على عدة تطبيقات لـ webhook لربط GitHub مع وكلاء OpenCode/Cursor. الملف الرئيسي هو `cursur-webhook.ts`.

---

## File Structure / هيكل الملفات

### 1. `cursur-webhook.ts` - Main Cursor Webhook Handler
**Purpose / الهدف:** Express server that handles GitHub webhooks and manages Cursor agent sessions

**Key Features / الميزات الرئيسية:**

#### Architecture / البنية:
- **Port:** 8081
- **Endpoint:** `POST /github/event`
- **Workspace:** `/home/github/numrh-platform` (hardcoded)
- **Dependencies:** Express, child_process, GitHub CLI (`gh`)

#### Event Handlers / معالجات الأحداث:

1. **GitHub Ping Event** (lines 45-48)
   - Verifies webhook connection
   - Returns `200 OK` with "pong"

2. **New Issue Created** (lines 59-78)
   - Event: `issues` with `action === 'opened'`
   - **Flow:**
     - Extracts issue title and body
     - Spawns new agent session: `agent -p <prompt> --output-format json`
     - Captures `session_id` from JSON output
     - Posts comment with session ID to GitHub issue
   - **Response:** 202 Accepted (async processing)

3. **New Comment Added** (lines 81-109)
   - Event: `issue_comment` with `action === 'created'`
   - **Flow:**
     - Filters out bot comments and internal tags
     - Searches for existing session ID in issue comments (`CURSOR_SID:` tag)
     - If session exists: `agent --resume <session_id>`
     - If no session: starts fresh `agent`
     - Truncates response to 1000 chars for GitHub comment limits
     - Posts update comment
   - **Response:** 202 Accepted (async processing)

#### Key Functions / الوظائف الرئيسية:

```typescript
findSessionId(issueNum: number, repo: string): Promise<string | null>
```
- Uses GitHub CLI to fetch issue comments
- Searches for `CURSOR_SID:` tag in comment bodies
- Returns most recent session ID found

```typescript
sh(str: string): string
```
- Helper to escape strings for shell execution
- Prevents command injection vulnerabilities

#### Security Considerations / اعتبارات الأمان:
- ✅ Shell command escaping via `sh()` helper
- ✅ Bot comment filtering to prevent loops
- ⚠️ Hardcoded workspace path
- ⚠️ No authentication/authorization checks
- ⚠️ No rate limiting

---

### 2. `server.js` - OpenCode Webhook Server
**Purpose / الهدف:** Alternative Express server using OpenCode SDK directly

**Key Differences / الاختلافات الرئيسية:**

#### Architecture / البنية:
- **Port:** 8081 (configurable via `PORT` env var)
- **Endpoint:** `POST /github/event`
- **Dependencies:** Express, OpenCode SDK, node-fetch
- **Model:** Configurable via `MODEL` env var (default: `google/gemini-2.0-flash-exp`)

#### Command Parsing / تحليل الأوامر:
```javascript
parseCommand(comment)
```
- Supports: `/opencode plan <input>`, `/opencode run <input>`, `/opencode explain <input>`
- Also accepts: `/oc` as shorthand

#### Session Management / إدارة الجلسات:
- Creates OpenCode session via SDK
- Uses SSE (Server-Sent Events) to stream responses
- Deletes session after completion
- Posts results as GitHub comments

#### SSE Event Handling / معالجة أحداث SSE:
```javascript
waitForResponseViaSSE(sessionId, timeout = 120000)
```
- Subscribes to `/event` endpoint
- Listens for `message.part.updated` events
- Collects text parts until completion
- Handles timeouts and errors

#### Key Differences from cursur-webhook.ts:
- ✅ Uses OpenCode SDK instead of CLI `agent` command
- ✅ More flexible model configuration
- ✅ Better error handling with SSE
- ✅ Supports multiple command types (plan/run/explain)
- ⚠️ Different API structure (expects `repository`, `issueNumber`, `comment` in body)

---

### 3. `index.ts` - GitHub Actions Workflow Handler
**Purpose / الهدف:** Main entry point for GitHub Actions workflow (not a webhook server)

**Key Features / الميزات الرئيسية:**

#### Architecture / البنية:
- Runs as GitHub Action (not standalone server)
- Uses Bun runtime
- Spawns local OpenCode server on port 4096
- Handles `issue_comment` and `pull_request_review_comment` events

#### Workflow / سير العمل:
1. Validates comment contains `/opencode` or `/oc`
2. Creates OpenCode session
3. Handles three scenarios:
   - **Issue:** Creates new branch, processes, creates PR
   - **Local PR:** Checks out branch, processes, pushes changes
   - **Fork PR:** Checks out fork branch, processes, pushes to fork
4. Subscribes to session events via SSE
5. Updates GitHub comment with results

#### Advanced Features / الميزات المتقدمة:
- Image/file attachment support
- Git configuration management
- Permission checking
- Session sharing (optional)
- PR creation with co-authors
- Branch management (local and fork)

---

## Comparison Table / جدول المقارنة

| Feature | cursur-webhook.ts | server.js | index.ts |
|---------|------------------|-----------|----------|
| **Type** | Standalone server | Standalone server | GitHub Action |
| **Port** | 8081 | 8081 (env) | N/A (Action) |
| **Agent** | CLI `agent` command | OpenCode SDK | OpenCode SDK |
| **Session Management** | Manual (via CLI) | SDK-based | SDK-based |
| **Response Method** | CLI stdout | SSE streaming | SSE streaming |
| **Git Operations** | None | None | Full (branch, commit, PR) |
| **Command Parsing** | None (uses comment body) | `/opencode plan/run/explain` | `/opencode` or `/oc` |
| **Workspace** | Hardcoded path | N/A | Repository root |
| **Use Case** | Simple agent integration | OpenCode integration | Full CI/CD workflow |

---

## Data Flow / تدفق البيانات

### cursur-webhook.ts Flow:
```
GitHub Webhook → Express Server → Parse Event
  ├─ Issue Opened → Spawn `agent` CLI → Get session_id → Post comment
  └─ Comment Added → Find session_id → Resume/Start agent → Post update
```

### server.js Flow:
```
GitHub Webhook → Express Server → Parse Command
  → Create OpenCode Session → Send Prompt → Subscribe SSE
  → Collect Response → Post GitHub Comment → Delete Session
```

### index.ts Flow:
```
GitHub Action Triggered → Validate Comment → Create Session
  → Checkout Branch → Process with OpenCode → Check Changes
  → Commit & Push → Create/Update PR → Update Comment
```

---

## Potential Issues / المشاكل المحتملة

### cursur-webhook.ts:
1. **Hardcoded Workspace Path** (line 10)
   - Should be configurable via environment variable
   - Limits to single repository

2. **No Error Recovery**
   - If agent command fails, no retry mechanism
   - Session ID might be lost if comment posting fails

3. **Response Truncation** (line 102)
   - 1000 char limit might cut important information
   - No pagination or follow-up comments

4. **Security Concerns:**
   - No webhook signature verification
   - No authentication on endpoint
   - Shell command injection risk (mitigated by `sh()` but not perfect)

5. **Session ID Storage**
   - Relies on GitHub comments for session persistence
   - No cleanup of old sessions
   - Could fail if comments are deleted

### server.js:
1. **SSE Timeout** (120s default)
   - Might be too short for complex tasks
   - No progress updates during long operations

2. **Error Handling**
   - Errors posted as comments but no retry
   - Session might not be cleaned up on error

3. **Command Parsing**
   - Limited to specific command format
   - No support for multi-line commands

---

## Recommendations / التوصيات

### For cursur-webhook.ts:
1. ✅ Make workspace path configurable
2. ✅ Add webhook signature verification
3. ✅ Implement session cleanup mechanism
4. ✅ Add rate limiting
5. ✅ Support multiple repositories
6. ✅ Add logging/monitoring
7. ✅ Implement retry logic for failed operations
8. ✅ Add health check endpoint

### For server.js:
1. ✅ Add webhook signature verification
2. ✅ Make timeout configurable
3. ✅ Add progress updates for long operations
4. ✅ Implement command queue for concurrent requests
5. ✅ Add session persistence/cleanup

### General:
1. ✅ Use environment variables for all configuration
2. ✅ Add comprehensive error logging
3. ✅ Implement webhook signature verification (GitHub secret)
4. ✅ Add health check endpoints
5. ✅ Create unified configuration system
6. ✅ Add tests for webhook handlers

---

## Configuration / الإعداد

### Environment Variables Needed:

**cursur-webhook.ts:**
```bash
PORT=8081
WORKSPACE_PATH=/home/github/numrh-platform  # Should be env var
```

**server.js:**
```bash
PORT=8081
OPENCODE_SERVER_URL=http://localhost:8080
GITHUB_TOKEN=your_token
MODEL=google/gemini-2.0-flash-exp
```

**index.ts:**
```bash
MODEL=provider/model
AGENT=agent_name (optional)
SHARE=true/false (optional)
TOKEN=github_token (optional)
```

---

## Testing / الاختبار

### Test Files Found:
- `test_webhook.sh` - Basic curl test for webhook endpoint
- Multiple test files for OpenCode integration

### Test Command:
```bash
./test_webhook.sh
```

### Manual Test:
```bash
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: issues" \
  -d '{
    "action": "opened",
    "issue": {"number": 1, "title": "Test", "body": "Test issue"},
    "repository": {"full_name": "owner/repo"}
  }'
```

---

## Dependencies / التبعيات

### cursur-webhook.ts:
- `express` - Web server
- `child_process` - CLI execution
- GitHub CLI (`gh`) - Must be installed and authenticated

### server.js:
- `express` - Web server
- `@opencode-ai/sdk` - OpenCode SDK
- `node-fetch` - HTTP requests

### index.ts:
- `bun` - Runtime
- `@opencode-ai/sdk` - OpenCode SDK
- `@octokit/rest` - GitHub API
- `@actions/github` - GitHub Actions context

---

## Conclusion / الخلاصة

The codebase provides three different approaches to integrating GitHub with AI agents:

1. **cursur-webhook.ts** - Simple CLI-based agent integration
2. **server.js** - SDK-based OpenCode integration
3. **index.ts** - Full-featured GitHub Actions workflow

Each serves different use cases, with `cursur-webhook.ts` being the simplest and `index.ts` being the most comprehensive. The main webhook file (`cursur-webhook.ts`) is functional but could benefit from better configuration management, security enhancements, and error handling improvements.

يوفر المشروع ثلاث طرق مختلفة لربط GitHub مع وكلاء الذكاء الاصطناعي. الملف الرئيسي `cursur-webhook.ts` يعمل بشكل جيد لكن يحتاج تحسينات في الإعدادات والأمان ومعالجة الأخطاء.
