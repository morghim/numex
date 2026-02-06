# Webhook Route Debug Analysis

## Problem
When curling the workspace webhook endpoint:
```bash
curl -X POST http://localhost:3001/api/numrh-development-platform/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{}'
```

Returns: `{"error":"Not found"}` (404)

## Root Cause Analysis

### 1. Route Registration ✅
The route IS registered correctly:
- Route pattern: `/api/:workspace_name/github`
- Registered at position 9 in Express router stack
- Regex: `/^\/api(?:\/([^/]+?))\/github\/?(?=\/|$)/i`
- Registered BEFORE general `/api` route (position 10)

### 2. Workspace Exists ✅
- Workspace directory exists: `/workspaces/numrh-development-platform`
- Database exists: `/workspaces/numrh-development-platform/.opencode/database.db`
- Project registered in database:
  ```json
  {
    "id": "project-1769440833336",
    "name": "numrh-ai-development-platform",
    "workspacePath": "/workspaces/numrh-development-platform"
  }
  ```

### 3. Project Service Works ✅
Tested `projectService.getProjectByWorkspace('/workspaces/numrh-development-platform')` - returns project successfully.

### 4. Route Matching Issue ❌
The route pattern should match `/api/numrh-development-platform/github/event`, but:
- No debug logs appear (route handler not being called)
- Returns generic 404 from catch-all handler
- This suggests the route isn't matching OR middleware is failing silently

## Potential Issues

### Issue 1: Route Pattern Matching
The regex `/^\/api(?:\/([^/]+?))\/github\/?(?=\/|$)/i` matches:
- `/api/:workspace_name/github` (with optional trailing slash)
- Requires next character to be `/` or end of string

For path `/api/numrh-development-platform/github/event`:
- Should match `/api/numrh-development-platform/github`
- Router should then handle `/event`

**Possible problem**: Express might not be matching this correctly, or the router isn't receiving the request.

### Issue 2: Middleware Chain
The route has multiple middleware:
1. `webhookRateLimit` - rate limiting
2. `validateWorkspace` - validates workspace exists
3. `verifyWebhookSignature` - verifies GitHub webhook signature

**Possible problem**: One of these middleware might be failing and returning early, but we're not seeing the error.

### Issue 3: Body Parsing
The `isWebhookPath` function checks for workspace webhooks:
```typescript
/^\/api\/[^/]+\/github\/event/.test(path)
```

This should match, so body should be parsed as `express.raw()`.

**Possible problem**: Body parsing might be interfering with route matching.

## Solution

### Immediate Fix: Add Debug Logging
1. Added `req.originalUrl` to route debug log
2. Need to rebuild and restart API container to see logs

### Long-term Fix: Verify Route Matching
1. Check if route is actually being called
2. Add error handling in middleware chain
3. Verify body parsing is working correctly
4. Check if `verifyWebhookSignature` is failing (requires webhook secret)

## Testing Commands

### Test route matching:
```bash
docker exec opencode-api curl -X POST http://localhost:3001/api/numrh-development-platform/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{}' -v
```

### Check workspace exists:
```bash
docker exec opencode-api ls -la /workspaces/
docker exec opencode-api find /workspaces -name ".opencode" -type d
```

### Check database:
```bash
docker exec opencode-api node -e "
const { createProjectDatabase } = require('./dist/src/database/db.js');
const { ProjectRepository } = require('./dist/src/database/repositories/project.repository.js');
const db = createProjectDatabase('/workspaces/numrh-development-platform');
db.initialize().then(() => {
  const repo = new ProjectRepository(db);
  const projects = repo.getAll();
  console.log('Projects:', JSON.stringify(projects, null, 2));
  db.close();
});
"
```

### Check registered routes:
```bash
docker exec opencode-api node -e "
const app = require('./dist/src/server.js').default;
const routes = app._router?.stack || [];
routes.forEach((r, i) => {
  if (r.route) console.log(i, 'ROUTE:', r.route.path, r.route.methods);
  else if (r.regexp) console.log(i, 'MIDDLEWARE:', r.regexp.toString());
});
"
```

## Next Steps

1. **Rebuild API container** with updated debug logging
2. **Test the route** and check logs for route matching
3. **Verify middleware chain** - check if any middleware is failing
4. **Check webhook signature verification** - might need to bypass for testing
5. **Fix the root cause** once identified
