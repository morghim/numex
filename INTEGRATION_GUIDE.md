# Server Integration Guide
# دليل تكامل الخادم

## Overview / نظرة عامة

The webhook server now serves both:
- **Webhook endpoints** for GitHub integration
- **API endpoints** for the management UI
- **Frontend UI** as the main interface

All running on the same port (default: 8081).

## Architecture / البنية المعمارية

```
http://localhost:8081/
├── / (root)              → Frontend UI (React SPA)
├── /api/*                → API endpoints (REST API)
├── /github/event         → GitHub webhook endpoint
├── /event/github         → GitHub webhook alias
└── /health               → Health check
```

## Setup / الإعداد

### 1. Install Dependencies

```bash
npm install
```

### 2. Build Frontend UI

```bash
# Option 1: Use the script
npm run build:ui

# Option 2: Manual build
cd frontend
npm install
npm run build
cd ..
```

### 3. Run Database Migrations

```bash
npm run migrate
```

### 4. Create Admin User

```bash
tsx scripts/create-admin-user.ts admin admin@example.com SecurePassword123!
```

### 5. Start Server

```bash
# Development mode
npm run webhook:dev

# Production mode
npm run build
npm run webhook
```

## Access Points / نقاط الوصول

Once the server is running:

- **UI**: http://localhost:8081/
- **API**: http://localhost:8081/api
- **Webhook**: http://localhost:8081/github/event
- **Health**: http://localhost:8081/health

## Configuration / التكوين

### Environment Variables

Add to `.env`:

```bash
# Server port (default: 8081)
PORT=8081

# CORS allowed origins (comma-separated)
ALLOWED_ORIGINS=http://localhost:8081,http://localhost:5173

# Node environment
NODE_ENV=production
```

### Frontend Configuration

The frontend automatically uses relative URLs (`/api`) when served from the same server, so no configuration needed.

## Development Workflow / سير العمل للتطوير

### Option 1: Full Integration (Recommended)

1. Build frontend once:
   ```bash
   npm run build:ui
   ```

2. Start server:
   ```bash
   npm run webhook:dev
   ```

3. Access UI at http://localhost:8081/

### Option 2: Separate Development

1. Start webhook server:
   ```bash
   npm run webhook:dev
   ```

2. Start frontend dev server (separate terminal):
   ```bash
   cd frontend
   npm run dev
   ```

3. Frontend will proxy API requests to the webhook server

## Production Deployment / النشر للإنتاج

### Build Steps

```bash
# 1. Install dependencies
npm install
cd frontend && npm install && cd ..

# 2. Build frontend
npm run build:ui

# 3. Build backend
npm run build

# 4. Run migrations
npm run migrate

# 5. Create admin user
tsx scripts/create-admin-user.ts admin admin@example.com SecurePassword123!

# 6. Start server
npm run webhook
```

### Docker Deployment

```dockerfile
# Build frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ .
RUN npm run build

# Build backend
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Run server
CMD ["npm", "run", "webhook"]
```

## Troubleshooting / حل المشاكل

### UI Not Loading

**Problem**: UI shows "Frontend UI not built" message

**Solution**:
```bash
npm run build:ui
```

### API Requests Failing

**Problem**: CORS errors or 404 on API routes

**Solution**:
1. Check `ALLOWED_ORIGINS` in `.env`
2. Verify API routes are mounted: `app.use('/api', apiRoutes)`
3. Check server logs for errors

### Webhook Not Working

**Problem**: GitHub webhooks return 404 or fail

**Solution**:
1. Verify webhook routes are before static file serving
2. Check webhook secret configuration
3. Verify raw body parsing for webhook endpoints

### Static Files Not Serving

**Problem**: Assets (JS, CSS) return 404

**Solution**:
1. Verify `frontend/dist` directory exists
2. Check `frontend/dist/assets` contains built files
3. Ensure static middleware is configured correctly

## Security Considerations / اعتبارات الأمان

### Webhook Security

- Webhook endpoints use raw body parsing for signature verification
- Security headers are NOT applied to webhook routes (to avoid breaking signature verification)
- Webhook secret must be configured in `.env`

### API Security

- All API routes have security headers
- Rate limiting applied to API routes
- CORS configured for allowed origins
- Input sanitization enabled

### Static File Security

- Static files served with appropriate headers
- No sensitive data in frontend build
- SPA routing handled securely

## File Structure / هيكل الملفات

```
opencode-github-bridge/
├── src/
│   ├── webhook-server.ts      # Main server (webhooks + API + UI)
│   ├── api/
│   │   └── routes/            # API routes
│   └── middleware/            # Security & auth middleware
├── frontend/
│   ├── dist/                  # Built frontend (served by webhook server)
│   └── src/                   # Frontend source
└── scripts/
    └── build-ui.sh            # Build script
```

## Next Steps / الخطوات التالية

1. **Complete API Routes**: Add project, task, agent endpoints
2. **Build Frontend Pages**: Create dashboard, projects, tasks pages
3. **Add Real-time**: WebSocket for live updates
4. **Testing**: Add integration tests
5. **Monitoring**: Add logging and metrics

---

**Status**: ✅ Server integration complete - UI, API, and webhooks on same port
