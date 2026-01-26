# Deep Analysis: GitHub Webhook Ping Event Workflow

## Request Overview

```bash
curl -X POST http://62.171.177.119/api/numrh-ai-development-platform/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{}'
```

**Request Details:**
- **Method**: `POST`
- **URL**: `/api/numrh-ai-development-platform/github/event`
- **Headers**: 
  - `Content-Type: application/json`
  - `X-GitHub-Event: ping`
- **Body**: `{}` (empty JSON object)

---

## Complete Request Flow

### Phase 1: Server Entry Point (`src/server.ts`)

#### 1.1 Request Logger Middleware (FIRST)
```typescript
app.use((req: Request, res: Response, next: NextFunction) => {
  const timestamp = new Date().toISOString();
  process.stdout.write(`\n[${timestamp}] ⚡ INCOMING REQUEST: ${req.method} ${req.path}\n`);
  process.stdout.write(`[${timestamp}] 📍 Original URL: ${req.originalUrl}\n`);
  process.stdout.write(`[${timestamp}] 📋 Headers: X-GitHub-Event=${req.headers['x-github-event'] || 'none'}\n`);
  next();
});
```

**Output:**
```
[2026-01-26T...] ⚡ INCOMING REQUEST: POST /api/numrh-ai-development-platform/github/event
[2026-01-26T...] 📍 Original URL: /api/numrh-ai-development-platform/github/event
[2026-01-26T...] 📋 Headers: X-GitHub-Event=ping
```

#### 1.2 Trust Proxy Configuration
```typescript
app.set('trust proxy', true);
```
- Allows Express to read `X-Forwarded-For` headers from reverse proxy (nginx)
- Important for getting correct client IP when behind proxy

#### 1.3 CORS Check
```typescript
function isWebhookPath(path: string): boolean {
  return (
    path.startsWith('/github/event') ||
    path.startsWith('/event/github') ||
    /^\/api\/[^/]+\/github\/event/.test(path) // workspace-specific webhook
  );
}

app.use((req, res, next) => {
  if (isWebhookPath(req.path)) {
    return next(); // Skip CORS for webhooks
  }
  configureCORS(allowedOrigins)(req, res, next);
});
```

**Result**: 
- Path `/api/numrh-ai-development-platform/github/event` matches regex `/^\/api\/[^/]+\/github\/event/`
- ✅ CORS is **skipped** (webhooks don't need CORS)

#### 1.4 Cookie Parser
```typescript
app.use(cookieParser());
```
- Parses cookies if present (not relevant for webhooks)

#### 1.5 Body Parsing (CRITICAL)
```typescript
app.use((req, res, next) => {
  if (isWebhookPath(req.path)) {
    express.raw({ type: 'application/json' })(req, res, next);
  } else {
    express.json({ limit: '10mb' })(req, res, next);
  }
});
```

**Result**:
- Body is parsed as **raw Buffer** (not JSON)
- This is required for webhook signature verification
- `req.body` = `Buffer` containing `'{}'`

#### 1.6 Input Sanitization
```typescript
app.use((req, res, next) => {
  if (isWebhookPath(req.path)) {
    return next(); // Skip sanitization
  }
  sanitizeInput(req, res, next);
});
```
- ✅ **Skipped** for webhooks

#### 1.7 Security Headers
```typescript
app.use((req, res, next) => {
  if (isWebhookPath(req.path)) {
    return next(); // Skip security headers
  }
  securityHeaders(req, res, next);
});
```
- ✅ **Skipped** for webhooks

#### 1.8 Rate Limiting
```typescript
app.use((req, res, next) => {
  if (isWebhookPath(req.path) || ...) {
    return next(); // Skip rate limiting
  }
  apiRateLimit(req, res, next);
});
```
- ✅ **Skipped** for webhooks (webhooks have their own rate limit later)

---

### Phase 2: Route Matching

Routes are checked in **registration order**:

#### 2.1 Health Check Route
```typescript
app.get('/health', ...)
```
- ❌ **No match** (different method: GET vs POST)

#### 2.2 Workspace Webhook Route ⚠️ **THIS MATCHES**
```typescript
app.use('/api/:workspace_name/github', (req, res, next) => {
  process.stdout.write(`\n✅ [ROUTE MATCH] Workspace webhook route matched!\n`);
  process.stdout.write(`   Method: ${req.method}\n`);
  process.stdout.write(`   Path: ${req.path}\n`);
  process.stdout.write(`   Params: ${JSON.stringify(req.params)}\n`);
  workspaceWebhookRoutes(req, res, next);
});
```

**Route Pattern**: `/api/:workspace_name/github`
**Request Path**: `/api/numrh-ai-development-platform/github/event`
**Match**: ✅ **YES**

**Extracted Params**:
```javascript
{
  workspace_name: 'numrh-ai-development-platform'
}
```

**Output**:
```
✅ [ROUTE MATCH] Workspace webhook route matched!
   Method: POST
   Path: /event
   Params: {"workspace_name":"numrh-ai-development-platform"}
```

**Note**: The router strips `/api/:workspace_name/github` from the path, so `req.path` inside the router becomes `/event`

#### 2.3 General API Route
```typescript
app.use('/api', apiRoutes);
```
- ⚠️ **Should NOT match** if workspace route matches first (which it does)

---

### Phase 3: Workspace Webhook Router (`src/api/routes/workspace-webhook.routes.ts`)

The router handles `/event` (since `/api/:workspace_name/github` was already matched)

#### 3.1 Route Handler Registration
```typescript
router.post(
  '/event',
  (req, res, next) => {
    process.stdout.write(`\n🎯 [ROUTER] POST /event handler called!\n`);
    process.stdout.write(`   Path: ${req.path}\n`);
    process.stdout.write(`   Params: ${JSON.stringify(req.params)}\n`);
    next();
  },
  webhookRateLimit,        // Middleware 1
  validateWorkspace,       // Middleware 2
  verifyWebhookSignature,  // Middleware 3
  async (req, res) => {    // Main handler
    // Event processing
  }
);
```

**Output**:
```
🎯 [ROUTER] POST /event handler called!
   Path: /event
   Params: {"workspace_name":"numrh-ai-development-platform"}
```

#### 3.2 Webhook Rate Limiting
```typescript
export const webhookRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 1000, // 1000 requests per hour
  message: 'Too many webhook requests',
  standardHeaders: true,
  legacyHeaders: false,
});
```

**Action**: 
- Checks if client has exceeded 1000 requests/hour
- If exceeded: Returns 429 (Too Many Requests)
- If OK: Continues to next middleware

#### 3.3 Validate Workspace ⚠️ **CRITICAL STEP**

```typescript
async function validateWorkspace(
  req: WorkspaceWebhookRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const { workspace_name } = req.params;
  // workspace_name = 'numrh-ai-development-platform'
  
  // Sanitize workspace name
  const sanitizedName = workspaceNameStr.replace(/[^a-zA-Z0-9_-]/g, '');
  // Result: 'numrh-ai-development-platform' (no change)
  
  // Resolve workspace path
  const workspacesDir = config.workspacesDir || '/workspaces';
  // Default: '/workspaces' (if DOCKER_CONTAINER is set)
  //         or 'process.cwd()/workspaces' (if not in Docker)
  
  const workspacePath = path.join(workspacesDir, sanitizedName);
  // Result: '/workspaces/numrh-ai-development-platform'
  
  // Try to get project from database
  const projectData = await projectService.getProjectByWorkspace(workspacePath);
  
  if (!projectData) {
    // ❌ FAILURE: Returns 404
    res.status(404).json({
      error: 'Workspace not found',
      message: `No project found for workspace: ${sanitizedName}`,
      workspace: sanitizedName,
    });
    return;
  }
  
  // ✅ SUCCESS: Attach workspace context
  req.workspaceContext = {
    workspaceName: sanitizedName,
    workspacePath: projectData.project.workspacePath,
    projectId: projectData.project.id,
    projectName: projectData.project.name,
    githubRepo: projectData.project.githubRepo,
  };
  
  next();
}
```

**What `getProjectByWorkspace` does** (`src/services/project.service.ts`):
```typescript
async getProjectByWorkspace(workspacePath: string): Promise<ProjectWithAgents | null> {
  const resolvedPath = path.resolve(workspacePath);
  // Result: '/workspaces/numrh-ai-development-platform'
  
  // Open project database
  const dbManager = createProjectDatabase(resolvedPath);
  await dbManager.initialize();
  
  // Database path: '/workspaces/numrh-ai-development-platform/.opencode/database.db'
  
  const projectRepo = new ProjectRepository(dbManager);
  const project = projectRepo.getByWorkspacePath(resolvedPath);
  
  if (!project) {
    dbManager.close();
    return null; // ❌ No project found
  }
  
  // Get agents for this project
  const agentRepo = new AgentRepository(dbManager);
  const agents = agentRepo.getByProject(project.id);
  
  dbManager.close();
  
  return { project, agents }; // ✅ Project found
}
```

**Possible Failure Points**:
1. ❌ Workspace directory doesn't exist: `/workspaces/numrh-ai-development-platform`
2. ❌ Database file doesn't exist: `/workspaces/numrh-ai-development-platform/.opencode/database.db`
3. ❌ No project record in database for this workspace path
4. ❌ Database is corrupted or inaccessible

**Success Output**:
```
✅ Workspace validated: numrh-ai-development-platform (project: <project_name>)
```

#### 3.4 Verify Webhook Signature ⚠️ **AUTHENTICATION**

```typescript
function verifyWebhookSignature(
  req: WorkspaceWebhookRequest,
  res: Response,
  next: NextFunction
): void {
  const signature = req.headers['x-hub-signature-256'] || req.headers['X-Hub-Signature-256'];
  const rawBody = req.body; // Buffer from express.raw()
  
  // Check if body is Buffer
  if (!rawBody || !Buffer.isBuffer(rawBody)) {
    res.status(500).json({
      error: 'Server configuration error',
      message: 'Webhook body parsing failed',
    });
    return;
  }
  
  // Get webhook secret from config
  const webhookSecret = config.githubWebhookSecret;
  // From env: GITHUB_WEBHOOK_SECRET
  
  // Verify signature
  const isValid = verifyGitHubWebhook(rawBody, signature, webhookSecret);
  
  if (!isValid) {
    res.status(401).json({
      error: 'Invalid webhook signature',
      message: 'Request signature does not match expected signature',
    });
    return;
  }
  
  // Parse JSON body after verification
  req.body = JSON.parse(rawBody.toString('utf8'));
  // req.body = {} (empty object)
  
  next();
}
```

**Signature Verification Logic** (`src/utils/webhook-verification.ts`):
```typescript
export function verifyGitHubWebhook(
  payload: string | Buffer,
  signature: string | string[] | undefined,
  secret: string | undefined
): boolean {
  // If no secret configured, allow (development mode)
  if (!secret) {
    console.warn('⚠️  GITHUB_WEBHOOK_SECRET not set - webhook verification disabled');
    return true; // ⚠️ Allows unsigned requests in development
  }
  
  // If no signature provided, reject
  if (!signature) {
    console.error('❌ Missing X-Hub-Signature-256 header');
    return false; // ❌ Rejects curl test without signature
  }
  
  // Extract signature (format: "sha256=<hex>")
  const receivedSignature = sig.substring(7);
  
  // Calculate expected signature
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payloadBuffer)
    .digest('hex');
  
  // Constant-time comparison
  const isValid = crypto.timingSafeEqual(
    Buffer.from(receivedSignature, 'hex'),
    Buffer.from(expectedSignature, 'hex')
  );
  
  return isValid;
}
```

**Important Notes**:
- ⚠️ **curl test without signature will FAIL** if `GITHUB_WEBHOOK_SECRET` is set
- ✅ **curl test will PASS** if `GITHUB_WEBHOOK_SECRET` is **not set** (development mode)
- Real GitHub webhooks always include `X-Hub-Signature-256` header

**After Verification**:
- `req.body` is parsed from Buffer to JSON object: `{}`

#### 3.5 Main Event Handler

```typescript
async (req: WorkspaceWebhookRequest, res: Response, next: NextFunction) => {
  try {
    // Extract event type from header
    const eventHeader = req.headers['x-github-event'] || req.headers['X-GitHub-Event'];
    const event = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;
    // event = 'ping'
    
    const { workspaceContext } = req;
    // workspaceContext = {
    //   workspaceName: 'numrh-ai-development-platform',
    //   workspacePath: '/workspaces/numrh-ai-development-platform',
    //   projectId: 'project-...',
    //   projectName: '...',
    //   githubRepo: '...'
    // }
    
    if (!event) {
      res.status(400).json({
        error: 'Missing event type',
        message: 'X-GitHub-Event header is required',
      });
      return;
    }
    
    console.log(`📥 [${workspaceContext?.workspaceName}] Received webhook event: ${event}`);
    // Output: 📥 [numrh-ai-development-platform] Received webhook event: ping
    
    // Handle ping event
    if (event === 'ping' || event.toLowerCase() === 'ping') {
      await handlePingEvent(req, res);
      return;
    }
    
    // ... other event handlers (issues, pull_request, etc.)
  } catch (error: any) {
    console.error(`❌ [${req.workspaceContext?.workspaceName}] Error handling webhook:`, error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'An error occurred processing the webhook',
    });
  }
}
```

---

### Phase 4: Ping Event Handler

```typescript
async function handlePingEvent(
  req: WorkspaceWebhookRequest,
  res: Response
): Promise<void> {
  const deliveryId = req.headers['x-github-delivery'] || req.headers['X-GitHub-Delivery'];
  const hookId = req.headers['x-github-hook-id'] || req.headers['X-GitHub-Hook-ID'];
  const { workspaceContext } = req;
  
  console.log(`✅ GitHub connection verified for workspace: ${workspaceContext?.workspaceName}`);
  console.log(`📦 Delivery ID: ${deliveryId || '(none)'}`);
  console.log(`🔗 Hook ID: ${hookId || '(none)'}`);
  
  res.status(200).json({
    status: 'ok',
    message: 'pong',
    workspace: workspaceContext?.workspaceName,
    project: workspaceContext?.projectName,
    deliveryId: Array.isArray(deliveryId) ? deliveryId[0] : deliveryId,
    hookId: Array.isArray(hookId) ? hookId[0] : hookId,
  });
}
```

**Response**:
```json
{
  "status": "ok",
  "message": "pong",
  "workspace": "numrh-ai-development-platform",
  "project": "<project_name>",
  "deliveryId": "<delivery_id_or_null>",
  "hookId": "<hook_id_or_null>"
}
```

**HTTP Status**: `200 OK`

**Console Output**:
```
✅ GitHub connection verified for workspace: numrh-ai-development-platform
📦 Delivery ID: <delivery_id>
🔗 Hook ID: <hook_id>
```

---

## Complete Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. REQUEST ARRIVES                                              │
│    POST /api/numrh-ai-development-platform/github/event        │
│    Headers: X-GitHub-Event: ping                               │
│    Body: {}                                                     │
└────────────────────┬────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────┐
│ 2. SERVER MIDDLEWARE (src/server.ts)                           │
│    ├─ Request Logger ✅                                         │
│    ├─ Trust Proxy ✅                                            │
│    ├─ CORS Check ✅ (skipped for webhooks)                      │
│    ├─ Cookie Parser ✅                                          │
│    ├─ Body Parser ✅ (raw Buffer)                              │
│    ├─ Input Sanitization ✅ (skipped)                          │
│    ├─ Security Headers ✅ (skipped)                            │
│    └─ Rate Limiting ✅ (skipped)                               │
└────────────────────┬────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────┐
│ 3. ROUTE MATCHING                                               │
│    ✅ /api/:workspace_name/github → workspaceWebhookRoutes     │
│    Params: { workspace_name: 'numrh-ai-development-platform' }  │
└────────────────────┬────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────┐
│ 4. WORKSPACE WEBHOOK ROUTER (workspace-webhook.routes.ts)      │
│    Route: POST /event                                           │
│    ┌─────────────────────────────────────────────────────────┐ │
│    │ 4.1 Route Debug Logger ✅                               │ │
│    └─────────────────────────────────────────────────────────┘ │
│    ┌─────────────────────────────────────────────────────────┐ │
│    │ 4.2 Webhook Rate Limit ✅                                │ │
│    │     (1000 req/hour)                                      │ │
│    └─────────────────────────────────────────────────────────┘ │
│    ┌─────────────────────────────────────────────────────────┐ │
│    │ 4.3 Validate Workspace ⚠️ CRITICAL                      │ │
│    │     ├─ Extract workspace_name from params               │ │
│    │     ├─ Sanitize: 'numrh-ai-development-platform'         │ │
│    │     ├─ Resolve path: /workspaces/...                    │ │
│    │     ├─ Check if directory exists                        │ │
│    │     ├─ Open database: .../.opencode/database.db         │ │
│    │     ├─ Query project by workspace path                  │ │
│    │     └─ If not found → 404 ❌                            │ │
│    │     └─ If found → Attach workspaceContext ✅            │ │
│    └─────────────────────────────────────────────────────────┘ │
│    ┌─────────────────────────────────────────────────────────┐ │
│    │ 4.4 Verify Webhook Signature ⚠️ AUTHENTICATION          │ │
│    │     ├─ Get X-Hub-Signature-256 header                   │ │
│    │     ├─ Get GITHUB_WEBHOOK_SECRET from config            │ │
│    │     ├─ If no secret → Allow (dev mode) ✅               │ │
│    │     ├─ If no signature → Reject ❌                      │ │
│    │     ├─ Calculate HMAC SHA-256 signature                 │ │
│    │     ├─ Compare with received signature                   │ │
│    │     ├─ If invalid → 401 ❌                              │ │
│    │     └─ If valid → Parse JSON body ✅                     │ │
│    └─────────────────────────────────────────────────────────┘ │
│    ┌─────────────────────────────────────────────────────────┐ │
│    │ 4.5 Main Event Handler                                   │ │
│    │     ├─ Extract X-GitHub-Event header: 'ping'            │ │
│    │     ├─ Check event type                                  │ │
│    │     └─ Route to handlePingEvent() ✅                    │ │
│    └─────────────────────────────────────────────────────────┘ │
└────────────────────┬────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────┐
│ 5. PING EVENT HANDLER                                           │
│    ├─ Extract delivery ID and hook ID from headers              │
│    ├─ Log verification success                                   │
│    └─ Return 200 OK with pong response                          │
└────────────────────┬────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────┐
│ 6. RESPONSE                                                      │
│    Status: 200 OK                                                │
│    Body: {                                                       │
│      "status": "ok",                                             │
│      "message": "pong",                                          │
│      "workspace": "numrh-ai-development-platform",              │
│      "project": "<project_name>",                                │
│      "deliveryId": "...",                                        │
│      "hookId": "..."                                             │
│    }                                                             │
└─────────────────────────────────────────────────────────────────┘
```

---

## Critical Failure Points

### 1. Workspace Not Found (404)
**Location**: `validateWorkspace` middleware

**Causes**:
- Workspace directory doesn't exist: `/workspaces/numrh-ai-development-platform`
- Database file doesn't exist: `/workspaces/numrh-ai-development-platform/.opencode/database.db`
- No project record in database

**Solution**:
```bash
# Check if workspace exists
ls -la /workspaces/numrh-ai-development-platform

# Check if database exists
ls -la /workspaces/numrh-ai-development-platform/.opencode/database.db

# Create project if needed (via API or CLI)
```

### 2. Invalid Webhook Signature (401)
**Location**: `verifyWebhookSignature` middleware

**Causes**:
- `GITHUB_WEBHOOK_SECRET` is set but request has no/invalid signature
- Signature doesn't match calculated HMAC

**Solution**:
- For testing: Unset `GITHUB_WEBHOOK_SECRET` (allows unsigned requests)
- For production: Ensure GitHub webhook has correct secret configured
- For curl testing: Generate proper signature or use GitHub's webhook testing tool

### 3. Rate Limit Exceeded (429)
**Location**: `webhookRateLimit` middleware

**Causes**:
- More than 1000 requests/hour from same IP

**Solution**:
- Wait for rate limit window to reset
- Adjust rate limit configuration if needed

### 4. Route Not Matching (404)
**Location**: Route matching phase

**Causes**:
- Workspace route not registered before general `/api` route
- Path doesn't match regex pattern

**Solution**:
- Ensure workspace route is registered first in `server.ts`
- Verify path matches: `/api/:workspace_name/github/event`

---

## Testing the Flow

### Test 1: Check Route Matching
```bash
curl -X POST http://62.171.177.119/api/numrh-ai-development-platform/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{}' -v
```

**Expected Logs**:
```
[timestamp] ⚡ INCOMING REQUEST: POST /api/numrh-ai-development-platform/github/event
✅ [ROUTE MATCH] Workspace webhook route matched!
🎯 [ROUTER] POST /event handler called!
🔐 [VALIDATE] validateWorkspace middleware called!
```

### Test 2: Check Workspace Exists
```bash
# On server
ls -la /workspaces/numrh-ai-development-platform
ls -la /workspaces/numrh-ai-development-platform/.opencode/database.db
```

### Test 3: Check Signature Verification
```bash
# Without signature (will fail if GITHUB_WEBHOOK_SECRET is set)
curl -X POST http://62.171.177.119/api/numrh-ai-development-platform/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{}'

# With proper signature (requires secret)
# Use GitHub's webhook testing tool or generate signature manually
```

---

## Environment Variables

### Required for Webhook to Work:
- `GITHUB_WEBHOOK_SECRET` (optional for development, required for production)
- `WORKSPACES_DIR` (default: `/workspaces` in Docker, `./workspaces` on host)
- `DOCKER_CONTAINER` (set to `true` in Docker to use `/workspaces`)

### Workspace Configuration:
- Workspace must exist at: `$WORKSPACES_DIR/numrh-ai-development-platform`
- Project database must exist at: `$WORKSPACES_DIR/numrh-ai-development-platform/.opencode/database.db`
- Project record must exist in database with matching `workspacePath`

---

## Summary

The workflow processes a GitHub ping event through:

1. **Server Middleware** → Logs request, parses body as raw Buffer
2. **Route Matching** → Matches `/api/:workspace_name/github` pattern
3. **Workspace Validation** → Verifies workspace exists and loads project
4. **Signature Verification** → Validates webhook authenticity (if secret configured)
5. **Event Routing** → Routes to `handlePingEvent` for ping events
6. **Response** → Returns 200 OK with pong message

**Key Points**:
- ✅ Webhook path bypasses CORS, sanitization, and security headers
- ✅ Body is parsed as raw Buffer for signature verification
- ✅ Workspace must exist and have a project configured
- ✅ Signature verification can be disabled in development
- ✅ Ping events return immediately with 200 OK
