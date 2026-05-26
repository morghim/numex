# Webhook Request Flow Documentation

## Request Flow for: `POST /api/numrh-development-platform/github/event`

### 1. Request Arrives at Server
- **URL**: `http://62.171.177.119/api/numrh-development-platform/github/event`
- **Method**: `POST`
- **Headers**: `Content-Type: application/json`, `X-GitHub-Event: ping`
- **Body**: `{}`

### 2. Middleware Chain (in order)

#### 2.1 Trust Proxy
```typescript
app.set('trust proxy', true);
```
- Allows Express to read X-Forwarded-For headers

#### 2.2 CORS Check
```typescript
function isWebhookPath(path: string): boolean {
  return (
    path.startsWith('/github/event') ||
    path.startsWith('/event/github') ||
    /^\/api\/[^/]+\/github\/event/.test(path) // workspace-specific webhook
  );
}
```
- **Path**: `/api/numrh-development-platform/github/event`
- **Match**: ✅ YES (matches regex `/^\/api\/[^/]+\/github\/event/`)
- **Action**: Skip CORS, continue to next middleware

#### 2.3 Cookie Parser
```typescript
app.use(cookieParser());
```
- Parses cookies (if any)

#### 2.4 Body Parsing
```typescript
if (isWebhookPath(req.path)) {
  express.raw({ type: 'application/json' })(req, res, next);
}
```
- **Action**: Parse body as raw Buffer (needed for signature verification)

#### 2.5 Input Sanitization
- **Action**: Skipped (webhook path)

#### 2.6 Security Headers
- **Action**: Skipped (webhook path)

#### 2.7 Rate Limiting
```typescript
if (isWebhookPath(req.path) || ...) {
  return next();
}
```
- **Action**: Skipped (webhook path)

### 3. Route Matching (in registration order)

#### 3.1 Health Check Route
```typescript
app.get('/health', ...)
```
- **Match**: ❌ NO (different method and path)

#### 3.2 Workspace Webhook Route ⚠️ **THIS SHOULD MATCH**
```typescript
app.use('/api/:workspace_name/github', workspaceWebhookRoutes);
```
- **Pattern**: `/api/:workspace_name/github`
- **Request Path**: `/api/numrh-development-platform/github/event`
- **Expected Match**: ✅ YES
- **Params**: `{ workspace_name: 'numrh-development-platform' }`
- **Router**: `workspaceWebhookRoutes` (has `router.post('/event', ...)`)

**Inside Router:**
```typescript
router.post('/event', webhookRateLimit, validateWorkspace, verifyWebhookSignature, handler)
```
- **Full Path**: `/api/numrh-development-platform/github/event`
- **Match**: ✅ YES

#### 3.3 General API Route
```typescript
app.use('/api', apiRoutes);
```
- **Pattern**: `/api`
- **Request Path**: `/api/numrh-development-platform/github/event`
- **Match**: ⚠️ **POTENTIAL ISSUE** - This might match if workspace route doesn't match first
- **Action**: Should NOT match if workspace route is registered first

### 4. Workspace Webhook Handler Chain

If route matches correctly, the following middleware runs:

#### 4.1 Route Debug Logger
```typescript
(req, res, next) => {
  console.log(`🔍 [ROUTE DEBUG] POST /event handler called`);
  next();
}
```

#### 4.2 Webhook Rate Limit
```typescript
webhookRateLimit
```
- Checks rate limits for webhook requests

#### 4.3 Validate Workspace ⚠️ **COMMON FAILURE POINT**
```typescript
async function validateWorkspace(req, res, next) {
  const { workspace_name } = req.params; // Should be 'numrh-development-platform'
  
  // Sanitize
  const sanitizedName = workspaceNameStr.replace(/[^a-zA-Z0-9_-]/g, '');
  
  // Resolve path
  const workspacePath = path.join('/workspaces', sanitizedName);
  // Result: '/workspaces/numrh-development-platform'
  
  // Try to get project
  const projectData = await projectService.getProjectByWorkspace(workspacePath);
  
  if (!projectData) {
    // ⚠️ THIS RETURNS 404
    res.status(404).json({
      error: 'Workspace not found',
      message: `No project found for workspace: ${sanitizedName}`,
    });
    return;
  }
  
  // Attach context
  req.workspaceContext = { ... };
  next();
}
```

**Possible Issues:**
1. ❌ Workspace directory doesn't exist: `/workspaces/numrh-development-platform`
2. ❌ No project configured for this workspace
3. ❌ Project database doesn't have entry for this workspace path

#### 4.4 Verify Webhook Signature
```typescript
function verifyWebhookSignature(req, res, next) {
  const signature = req.headers['x-hub-signature-256'];
  const rawBody = req.body; // Buffer from express.raw()
  
  if (!isValid) {
    res.status(401).json({ error: 'Invalid webhook signature' });
    return;
  }
  
  // Parse JSON body
  req.body = JSON.parse(rawBody.toString('utf8'));
  next();
}
```

**Possible Issues:**
1. ❌ Missing `X-Hub-Signature-256` header (curl test doesn't have it)
2. ❌ Invalid signature (will return 401, not 404)

#### 4.5 Main Handler
```typescript
async (req, res) => {
  const event = req.headers['x-github-event']; // 'ping'
  
  if (event === 'ping') {
    await handlePingEvent(req, res);
    return;
  }
  
  // ... handle other events
}
```

### 5. If Route Doesn't Match

#### 5.1 UI Routes (GET only)
- Skipped (POST request)

#### 5.2 404 Handler ⚠️ **THIS IS WHAT'S RETURNING THE ERROR**
```typescript
app.use((req, res) => {
  console.log(`🔍 404 handler: path="${req.path}", method="${req.method}"`);
  res.status(404).json({ error: 'Not found', path: req.path });
});
```

**This means:**
- ❌ No route matched the request
- ❌ Request didn't reach any handler

## Debugging Steps

### Check Server Logs
Look for these log messages in order:

1. `🔍 [ROUTE DEBUG] Workspace webhook route matched` - Route was matched
2. `🔍 [ROUTE DEBUG] POST /event handler called` - Router handler called
3. `🔍 [VALIDATE] validateWorkspace called` - Validation started
4. `⚠️ Workspace not found or no project` - Workspace validation failed
5. `🔍 404 handler: path="..."` - Route didn't match at all

### Common Issues

#### Issue 1: Route Not Matching
**Symptoms**: See `🔍 404 handler` but NOT `🔍 [ROUTE DEBUG] Workspace webhook route matched`

**Possible Causes**:
- Route registration order issue (should be fixed now)
- Express route matching bug
- Path mismatch

**Solution**: Check if route is registered before `/api` route

#### Issue 2: Workspace Not Found
**Symptoms**: See `🔍 [VALIDATE]` but then `⚠️ Workspace not found`

**Possible Causes**:
- Workspace directory doesn't exist: `/workspaces/numrh-development-platform`
- No project configured in database for this workspace
- Workspace path mismatch

**Solution**: 
1. Check if directory exists: `ls -la /workspaces/numrh-development-platform`
2. Check project database for workspace entry
3. Verify workspace name matches exactly

#### Issue 3: Signature Verification Failing
**Symptoms**: See validation pass but get 401 error

**Solution**: Add proper signature header or skip verification for testing

## Testing Commands

### Test 1: Check if route matches
```bash
curl -X POST http://62.171.177.119/api/numrh-development-platform/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{}'
```

**Expected Logs**:
```
🔍 [ROUTE DEBUG] Workspace webhook route matched: POST /api/numrh-development-platform/github/event
🔍 [ROUTE DEBUG] POST /event handler called
🔍 [VALIDATE] validateWorkspace called
```

### Test 2: Check workspace exists
```bash
# On server
ls -la /workspaces/numrh-development-platform
```

### Test 3: Check project database
```bash
# Check if project exists for workspace
# This depends on your project service implementation
```
