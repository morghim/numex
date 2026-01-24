# Management UI Design Document
# وثيقة تصميم واجهة الإدارة

## Overview / نظرة عامة

This document outlines the design for a comprehensive management UI for the OpenCode GitHub Bridge platform with authentication, modern UX, and security best practices.

## Architecture / البنية المعمارية

### Technology Stack

**Frontend:**
- **React 18+** with TypeScript
- **Vite** for build tooling
- **React Router** for navigation
- **TanStack Query (React Query)** for data fetching
- **Zustand** for state management
- **Tailwind CSS** for styling
- **shadcn/ui** for UI components
- **React Hook Form** for forms
- **Zod** for validation

**Backend:**
- **Express.js** (existing)
- **JWT** for authentication
- **bcrypt** for password hashing
- **express-rate-limit** for rate limiting
- **helmet** for security headers
- **express-validator** for input validation
- **express-session** for session management

**Security:**
- **CORS** with whitelist
- **CSRF protection**
- **XSS prevention**
- **SQL injection prevention** (parameterized queries)
- **Rate limiting**
- **Input sanitization**

## Security Principles / مبادئ الأمان

### 1. Authentication & Authorization

**Authentication Flow:**
```
User Login → Credentials Validation → JWT Token Generation → Token Storage (httpOnly cookie) → API Requests with Token
```

**Features:**
- JWT tokens with expiration (15 minutes access, 7 days refresh)
- Refresh token rotation
- Password hashing with bcrypt (10 rounds)
- Account lockout after failed attempts (5 attempts, 15 minutes)
- Session management
- Logout on all devices option

**Authorization:**
- Role-Based Access Control (RBAC)
- Permission-based access
- Resource-level permissions
- API endpoint protection

### 2. Data Protection

- **Encryption at rest**: Database encryption
- **Encryption in transit**: HTTPS/TLS only
- **Sensitive data masking**: Passwords, tokens never exposed
- **Audit logging**: All actions logged with user, timestamp, IP

### 3. Input Validation & Sanitization

- **Server-side validation**: All inputs validated
- **Type checking**: Zod schemas for validation
- **SQL injection prevention**: Parameterized queries only
- **XSS prevention**: Content Security Policy (CSP)
- **File upload validation**: Type, size, content scanning

### 4. API Security

- **Rate limiting**: 
  - Login: 5 attempts per 15 minutes
  - API: 100 requests per minute per user
  - Webhooks: 1000 requests per hour
- **CORS**: Whitelist only
- **CSRF tokens**: For state-changing operations
- **Request signing**: For sensitive operations

### 5. Session Management

- **Secure cookies**: httpOnly, secure, sameSite
- **Token rotation**: Refresh tokens rotated on use
- **Session timeout**: 15 minutes inactivity
- **Concurrent session limit**: 3 active sessions per user

## Database Schema / مخطط قاعدة البيانات

### Users Table
```sql
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'user', -- admin, manager, user, viewer
  status TEXT NOT NULL DEFAULT 'active', -- active, inactive, locked
  failed_login_attempts INTEGER DEFAULT 0,
  locked_until DATETIME,
  last_login DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Roles & Permissions Table
```sql
CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  description TEXT,
  permissions TEXT NOT NULL, -- JSON array
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  PRIMARY KEY (user_id, role_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
);
```

### Sessions Table
```sql
CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  refresh_token_hash TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  expires_at DATETIME NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

### Audit Log Table
```sql
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  details TEXT, -- JSON
  ip_address TEXT,
  user_agent TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
```

## API Endpoints / نقاط نهاية API

### Authentication Endpoints
```
POST   /api/auth/login          - User login
POST   /api/auth/logout         - User logout
POST   /api/auth/refresh        - Refresh access token
POST   /api/auth/register        - User registration (admin only)
POST   /api/auth/forgot-password - Request password reset
POST   /api/auth/reset-password  - Reset password with token
GET    /api/auth/me             - Get current user
PUT    /api/auth/profile        - Update profile
PUT    /api/auth/password       - Change password
```

### Management Endpoints
```
GET    /api/projects            - List projects (with filters)
GET    /api/projects/:id        - Get project details
POST   /api/projects            - Create project (admin/manager)
PUT    /api/projects/:id        - Update project
DELETE /api/projects/:id        - Delete project

GET    /api/tasks               - List tasks (with filters)
GET    /api/tasks/:id           - Get task details
POST   /api/tasks               - Create task
PUT    /api/tasks/:id           - Update task
DELETE /api/tasks/:id           - Delete task

GET    /api/agents              - List agents
GET    /api/agents/:id         - Get agent details
PUT    /api/agents/:id          - Update agent (enable/disable)

GET    /api/workflows           - List workflows
GET    /api/workflows/:id       - Get workflow details

GET    /api/metrics             - Get metrics
GET    /api/metrics/agents/:id  - Get agent metrics

GET    /api/users               - List users (admin only)
POST   /api/users               - Create user (admin only)
PUT    /api/users/:id           - Update user (admin only)
DELETE /api/users/:id           - Delete user (admin only)
```

## UI/UX Design / تصميم واجهة المستخدم

### Design Principles

1. **Clarity**: Clear information hierarchy
2. **Consistency**: Uniform design patterns
3. **Feedback**: Immediate user feedback
4. **Efficiency**: Keyboard shortcuts, bulk actions
5. **Accessibility**: WCAG 2.1 AA compliance
6. **Responsive**: Mobile-first design

### Color Scheme
- **Primary**: Blue (#3B82F6)
- **Success**: Green (#10B981)
- **Warning**: Yellow (#F59E0B)
- **Error**: Red (#EF4444)
- **Neutral**: Gray scale (#F9FAFB to #111827)

### Layout Structure

```
┌─────────────────────────────────────────┐
│  Header (Logo, User Menu, Notifications)│
├──────────┬──────────────────────────────┤
│          │                              │
│ Sidebar  │  Main Content Area          │
│ (Nav)    │  (Dynamic based on route)   │
│          │                              │
│          │                              │
└──────────┴──────────────────────────────┘
```

### Key Pages

1. **Dashboard**
   - Overview cards (Projects, Tasks, Agents, Workflows)
   - Recent activity
   - Quick actions
   - Charts (task status, agent activity)

2. **Projects**
   - Project list with filters
   - Project cards with status
   - Create/Edit project modal
   - Project detail view

3. **Tasks**
   - Kanban board view
   - List view with filters
   - Task detail panel
   - Bulk actions

4. **Agents**
   - Agent list with status
   - Agent configuration
   - Agent metrics

5. **Workflows**
   - Workflow list
   - Workflow execution history
   - Workflow detail view

6. **Settings**
   - User profile
   - Security settings
   - System configuration (admin)

### Components

- **DataTable**: Sortable, filterable, paginated
- **KanbanBoard**: Drag-and-drop task management
- **StatusBadge**: Color-coded status indicators
- **Modal**: Reusable modal component
- **Form**: Form builder with validation
- **Chart**: Metrics visualization
- **Notification**: Toast notifications
- **Loading**: Skeleton loaders

## Implementation Plan / خطة التنفيذ

### Phase 1: Backend Foundation
1. Database migrations for users, roles, sessions
2. Authentication service
3. Authorization middleware
4. Security middleware (helmet, rate limiting, CORS)
5. API endpoints structure

### Phase 2: Frontend Setup
1. React + Vite setup
2. Routing configuration
3. State management setup
4. API client setup
5. Authentication context

### Phase 3: Core Features
1. Login/Logout pages
2. Dashboard
3. Projects management
4. Tasks management
5. Agents management

### Phase 4: Advanced Features
1. Workflows view
2. Metrics dashboard
3. Settings pages
4. User management (admin)

### Phase 5: Security & Polish
1. Security audit
2. Performance optimization
3. Accessibility improvements
4. Testing
5. Documentation

## Security Checklist / قائمة التحقق الأمنية

- [ ] HTTPS enforced
- [ ] Password complexity requirements
- [ ] Account lockout mechanism
- [ ] JWT token expiration
- [ ] Refresh token rotation
- [ ] CSRF protection
- [ ] XSS prevention (CSP)
- [ ] SQL injection prevention
- [ ] Rate limiting
- [ ] Input validation
- [ ] Output encoding
- [ ] Secure headers (helmet)
- [ ] Session security
- [ ] Audit logging
- [ ] Error handling (no sensitive data leaks)
- [ ] File upload validation
- [ ] Dependency scanning
- [ ] Security headers
- [ ] CORS configuration
- [ ] API authentication

## Accessibility / إمكانية الوصول

- Keyboard navigation
- Screen reader support
- ARIA labels
- Color contrast (WCAG AA)
- Focus indicators
- Alt text for images
- Form labels
- Error announcements

## Performance / الأداء

- Code splitting
- Lazy loading
- Image optimization
- API response caching
- Debounced search
- Virtual scrolling for large lists
- Optimistic updates

## Testing Strategy / استراتيجية الاختبار

- Unit tests (Jest + React Testing Library)
- Integration tests
- E2E tests (Playwright)
- Security testing
- Performance testing
- Accessibility testing

## Deployment / النشر

- Environment variables for configuration
- Docker containerization
- CI/CD pipeline
- Health check endpoints
- Monitoring and logging
- Backup strategy
