# Management UI Implementation Guide
# دليل تنفيذ واجهة الإدارة

## Overview / نظرة عامة

This guide provides step-by-step instructions for implementing and deploying the management UI with authentication, security, and modern UX.

## Architecture Summary / ملخص البنية المعمارية

### Backend Components
- **Authentication Service**: JWT-based auth with refresh tokens
- **Security Middleware**: Rate limiting, CORS, input sanitization
- **API Routes**: RESTful endpoints for all resources
- **Database**: SQLite with user, role, and session tables

### Frontend Components
- **React 18** with TypeScript
- **Vite** for fast development
- **React Router** for navigation
- **TanStack Query** for data fetching
- **Zustand** for state management
- **Tailwind CSS** for styling

## Installation Steps / خطوات التثبيت

### 1. Install Backend Dependencies

```bash
cd /home/github/opencode-github-bridge
npm install
```

This will install:
- `bcryptjs` - Password hashing
- `helmet` - Security headers
- `express-rate-limit` - Rate limiting
- `express-validator` - Input validation
- `cookie-parser` - Cookie handling

### 2. Run Database Migrations

```bash
npm run migrate
```

This will create the authentication tables:
- `users` - User accounts
- `roles` - Role definitions
- `user_roles` - User-role assignments
- `user_sessions` - Active sessions
- `audit_logs` - Audit trail

### 3. Create Initial Admin User

You can create an admin user via CLI or directly in the database:

**Option 1: Using Node REPL**
```bash
node
> const { authService } = require('./dist/services/auth.service.js');
> await authService.createUser('admin', 'admin@example.com', 'SecurePassword123!', 'Admin User', 'admin');
```

**Option 2: Add to migration script**
Create a script to initialize admin user (see below).

### 4. Install Frontend Dependencies

```bash
cd frontend
npm install
```

### 5. Configure Environment Variables

**Backend (.env)**
```bash
# API Server Port
API_PORT=3001

# CORS Allowed Origins (comma-separated)
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000

# Node Environment
NODE_ENV=development
```

**Frontend (.env)**
```bash
VITE_API_URL=http://localhost:3001/api
```

## Running the Application / تشغيل التطبيق

### Development Mode

**Terminal 1: Backend API Server**
```bash
npm run build
tsx src/api/server.ts
```

**Terminal 2: Frontend Development Server**
```bash
cd frontend
npm run dev
```

**Terminal 3: Webhook Server (existing)**
```bash
npm run webhook:dev
```

### Production Mode

**Build Frontend**
```bash
cd frontend
npm run build
```

**Serve Frontend** (you can use a static file server or integrate with Express)
```bash
# Option 1: Serve from Express
# Add static file serving to src/api/server.ts

# Option 2: Use nginx or similar
```

## Security Checklist / قائمة التحقق الأمنية

Before deploying to production:

- [ ] Change default admin password
- [ ] Set strong `GITHUB_WEBHOOK_SECRET`
- [ ] Configure HTTPS/TLS
- [ ] Set secure cookie flags in production
- [ ] Review CORS allowed origins
- [ ] Enable rate limiting
- [ ] Set up monitoring and logging
- [ ] Review audit logs regularly
- [ ] Keep dependencies updated
- [ ] Run security scans

## API Endpoints / نقاط نهاية API

### Authentication
- `POST /api/auth/login` - Login
- `POST /api/auth/logout` - Logout
- `POST /api/auth/refresh` - Refresh token
- `GET /api/auth/me` - Get current user

### Projects (to be implemented)
- `GET /api/projects` - List projects
- `GET /api/projects/:id` - Get project
- `POST /api/projects` - Create project
- `PUT /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project

### Tasks (to be implemented)
- `GET /api/tasks` - List tasks
- `GET /api/tasks/:id` - Get task
- `POST /api/tasks` - Create task
- `PUT /api/tasks/:id` - Update task
- `DELETE /api/tasks/:id` - Delete task

## Next Steps / الخطوات التالية

1. **Complete API Routes**: Implement project, task, agent, and workflow endpoints
2. **Build Frontend Pages**: Create dashboard, projects, tasks, agents pages
3. **Add Features**: 
   - Real-time updates (WebSocket)
   - File uploads
   - Export functionality
   - Advanced filtering
4. **Testing**: Add unit and integration tests
5. **Documentation**: API documentation with Swagger/OpenAPI

## Troubleshooting / حل المشاكل

### Authentication Issues

**Problem**: "Invalid credentials" on login
- Check username/password
- Verify user exists in database
- Check account lockout status

**Problem**: Token refresh fails
- Check cookie settings
- Verify refresh token in database
- Check token expiration

### CORS Issues

**Problem**: CORS errors in browser
- Verify `ALLOWED_ORIGINS` includes frontend URL
- Check CORS middleware configuration

### Database Issues

**Problem**: Migration fails
- Check database file permissions
- Verify SQLite version
- Check migration file syntax

## Security Best Practices / أفضل ممارسات الأمان

1. **Never commit secrets** to version control
2. **Use environment variables** for all configuration
3. **Enable HTTPS** in production
4. **Regular security updates** for dependencies
5. **Monitor audit logs** for suspicious activity
6. **Implement 2FA** for admin accounts (future enhancement)
7. **Regular backups** of database
8. **Input validation** on all endpoints
9. **Output encoding** to prevent XSS
10. **SQL injection prevention** (use parameterized queries)

## Support / الدعم

For issues or questions:
1. Check the [UI Design Document](docs/UI_DESIGN.md)
2. Review API documentation
3. Check audit logs for errors
4. Open an issue on GitHub
