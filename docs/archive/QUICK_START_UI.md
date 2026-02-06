# Quick Start Guide - UI Integration
# دليل البدء السريع - تكامل واجهة المستخدم

## 🚀 Quick Start / البدء السريع

### Step 1: Install Dependencies

```bash
# Install backend dependencies
npm install

# Install frontend dependencies
cd frontend && npm install && cd ..
```

### Step 2: Build Frontend

```bash
npm run build:ui
```

### Step 3: Run Migrations

```bash
npm run migrate
```

### Step 4: Create Admin User

```bash
tsx scripts/create-admin-user.ts admin admin@example.com YourSecurePassword123!
```

### Step 5: Start Server

```bash
# Development mode (with hot reload)
npm run webhook:dev

# Production mode
npm run build
npm run webhook
```

### Step 6: Access the Application

Open your browser and navigate to:

- **UI**: http://localhost:8081/
- **API**: http://localhost:8081/api
- **Health**: http://localhost:8081/health

## 📋 What's Running / ما يعمل

The server now provides:

1. **Frontend UI** (`/`) - React management interface
2. **API Endpoints** (`/api/*`) - REST API for the UI
3. **Webhook Endpoints** (`/github/event`) - GitHub webhook integration
4. **Health Check** (`/health`) - Server status

All on **port 8081** (configurable via `PORT` environment variable).

## 🔧 Development Workflow / سير العمل للتطوير

### Option 1: Integrated Development

1. Build frontend once:
   ```bash
   npm run build:ui
   ```

2. Start server with watch mode:
   ```bash
   npm run webhook:dev
   ```

3. Make changes to frontend:
   - Edit files in `frontend/src/`
   - Rebuild: `npm run build:ui`
   - Refresh browser

### Option 2: Separate Frontend Dev Server

1. Start webhook server:
   ```bash
   npm run webhook:dev
   ```

2. Start frontend dev server (separate terminal):
   ```bash
   cd frontend
   npm run dev
   ```

3. Frontend dev server proxies API requests to webhook server

## 🎯 Next Steps / الخطوات التالية

1. **Login**: Use the admin credentials you created
2. **Explore UI**: Navigate through the interface
3. **Build Features**: Add project, task, and agent management pages
4. **Test**: Verify webhook endpoints still work correctly

## ⚠️ Troubleshooting / حل المشاكل

### UI Not Showing

**Problem**: See "Frontend UI not built" message

**Solution**:
```bash
npm run build:ui
```

### Login Fails

**Problem**: "Invalid credentials" error

**Solution**:
1. Verify admin user was created: Check database or create again
2. Check password is correct
3. Verify database migrations ran: `npm run migrate`

### API Errors

**Problem**: 404 or CORS errors on API calls

**Solution**:
1. Check API routes are mounted: Look for `/api` in server logs
2. Verify CORS configuration in `.env`
3. Check browser console for specific errors

### Webhook Not Working

**Problem**: GitHub webhooks fail

**Solution**:
1. Verify webhook endpoint: http://localhost:8081/github/event
2. Check webhook secret in `.env`
3. Verify webhook routes are before static file serving

## 📚 Documentation / التوثيق

- **Design Document**: `docs/UI_DESIGN.md`
- **Implementation Guide**: `IMPLEMENTATION_GUIDE.md`
- **Integration Guide**: `INTEGRATION_GUIDE.md`
- **This Quick Start**: `QUICK_START_UI.md`

---

**Ready to go!** 🎉 The UI is now integrated with the webhook server on port 8081.
