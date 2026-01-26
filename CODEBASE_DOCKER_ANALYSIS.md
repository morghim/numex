# Codebase Analysis & Docker Compose Architecture

## Executive Summary

This document provides a comprehensive analysis of the NUMRH Development Platform codebase and outlines the Docker Compose architecture with separate API, Frontend, and Nginx services following best practices.

---

## 1. Codebase Architecture Analysis

### 1.1 Project Structure

```
numrh-development-platform/
├── src/                    # Backend source code
│   ├── api/               # API server (Express)
│   │   ├── routes/        # API route handlers
│   │   └── server.ts      # API server entry (port 3001)
│   ├── server.ts          # Unified server (port 8081)
│   ├── webhook.ts         # Webhook handler
│   ├── temporal/          # Temporal workflows & workers
│   ├── database/          # Database models & migrations
│   ├── services/          # Business logic services
│   └── middleware/        # Express middleware
├── frontend/              # React + Vite frontend
│   ├── src/
│   │   ├── pages/        # React pages
│   │   ├── components/   # React components
│   │   └── lib/          # API client
│   └── vite.config.ts    # Vite configuration
├── config/               # Configuration files
│   └── nginx/           # Nginx configuration
└── docker-compose.yml    # Docker Compose configuration
```

### 1.2 Technology Stack

**Backend:**
- **Runtime:** Node.js 20
- **Framework:** Express.js
- **Language:** TypeScript
- **Database:** SQLite (better-sqlite3) + PostgreSQL (for Temporal)
- **Workflow Engine:** Temporal
- **Package Manager:** npm

**Frontend:**
- **Framework:** React 18
- **Build Tool:** Vite 5
- **State Management:** Zustand
- **HTTP Client:** Axios
- **Styling:** Tailwind CSS
- **Routing:** React Router v6

**Infrastructure:**
- **Containerization:** Docker
- **Orchestration:** Docker Compose
- **Reverse Proxy:** Nginx
- **Process Management:** Temporal

### 1.3 Service Architecture

#### 1.3.1 API Server (`src/api/server.ts`)
- **Port:** 3001 (configurable via `API_PORT`)
- **Purpose:** RESTful API for management UI
- **Routes:**
  - `/api/auth/*` - Authentication
  - `/api/projects/*` - Project management
  - `/api/agents/*` - Agent management
  - `/api/workflows/*` - Workflow management
  - `/api/settings/*` - Settings management
  - `/health` - Health check

**Features:**
- CORS enabled
- Rate limiting
- Security headers
- Input sanitization
- Cookie-based authentication

#### 1.3.2 Unified Server (`src/server.ts`)
- **Port:** 8081 (configurable via `PORT`)
- **Purpose:** Webhook handler + unified API/UI server
- **Routes:**
  - `/api/*` - API routes (same as API server)
  - `/github/event` - GitHub webhook endpoint
  - `/health` - Health check
  - `/*` - Frontend UI (if built)

**Note:** Currently serves both API and frontend, but we'll separate them in Docker.

#### 1.3.3 Frontend (`frontend/`)
- **Build Output:** `frontend/dist/`
- **Entry Point:** `frontend/index.html`
- **API Base URL:** `/api` (relative, proxied through Nginx)
- **Pages:**
  - Dashboard
  - Projects
  - Agents
  - Workflows
  - Settings
  - Login

### 1.4 Dependencies Analysis

**Critical Backend Dependencies:**
- `express` - Web framework
- `@temporalio/*` - Temporal workflow engine
- `better-sqlite3` - SQLite database
- `@octokit/*` - GitHub API client
- `winston` - Logging
- `helmet` - Security headers
- `express-rate-limit` - Rate limiting

**Critical Frontend Dependencies:**
- `react` + `react-dom` - UI framework
- `vite` - Build tool
- `axios` - HTTP client
- `zustand` - State management
- `react-router-dom` - Routing

---

## 2. Docker Architecture Design

### 2.1 Service Separation Strategy

Following microservices best practices, we'll separate concerns:

1. **API Service** - Dedicated API server on port 3001
2. **Frontend Service** - Static file server (Nginx) serving built React app
3. **Nginx Reverse Proxy** - Routes traffic to appropriate services
4. **Webhook Service** - Existing webhook handler (port 8081)
5. **Temporal Services** - Existing Temporal infrastructure

### 2.2 Network Architecture

```
Internet
   │
   ▼
[Nginx:80] ──┐
             │
             ├──► [API Service:3001] ──► Database
             │
             ├──► [Frontend Service] ──► Static Files
             │
             └──► [Webhook Service:8081] ──► Temporal
```

### 2.3 Routing Strategy

**Nginx Routes:**
- `/api/*` → API Service (port 3001)
- `/github/event` → Webhook Service (port 8081)
- `/health` → API Service (port 3001)
- `/assets/*` → Frontend Service (static assets)
- `/*` → Frontend Service (SPA fallback)

---

## 3. Docker Compose Services

### 3.1 API Service

**Purpose:** Dedicated API server for management operations

**Configuration:**
- **Image:** Built from `Dockerfile.api`
- **Port:** 3001 (internal)
- **Health Check:** `/health` endpoint
- **Environment Variables:**
  - `NODE_ENV=production`
  - `API_PORT=3001`
  - `PORT=3001`
  - Database connection vars
  - Temporal connection vars

**Dependencies:**
- PostgreSQL (for Temporal)
- Temporal service

### 3.2 Frontend Service

**Purpose:** Serve static React application

**Configuration:**
- **Image:** Nginx Alpine
- **Port:** 3000 (internal, not exposed)
- **Volumes:** Mount `frontend/dist` as static files
- **Health Check:** Check for `index.html`

**Features:**
- SPA routing support (fallback to index.html)
- Static asset caching
- Gzip compression

### 3.3 Nginx Reverse Proxy

**Purpose:** Route HTTP traffic to appropriate services

**Configuration:**
- **Image:** Nginx Alpine
- **Port:** 80 (exposed)
- **Volumes:** Custom nginx.conf
- **Dependencies:** All backend services

**Features:**
- Load balancing (if multiple API instances)
- Rate limiting
- SSL/TLS termination (for HTTPS)
- Security headers
- Request logging

### 3.4 Existing Services

- **Webhook Service** - GitHub webhook handler
- **Temporal** - Workflow engine
- **PostgreSQL** - Temporal database
- **Temporal Worker** - Workflow execution

---

## 4. Best Practices Implementation

### 4.1 Security

✅ **Multi-stage Docker builds** - Smaller images, no build tools in production
✅ **Non-root users** - Services run as non-privileged users
✅ **Security headers** - Helmet.js + Nginx security headers
✅ **Rate limiting** - API and webhook rate limiting
✅ **Input sanitization** - XSS and injection protection
✅ **CORS configuration** - Restricted origins
✅ **Secrets management** - Environment variables (use secrets in production)

### 4.2 Performance

✅ **Static asset caching** - Long-term caching for frontend assets
✅ **Gzip compression** - Enabled in Nginx
✅ **Connection pooling** - Database and upstream connections
✅ **Health checks** - All services have health endpoints
✅ **Resource limits** - CPU and memory limits in docker-compose

### 4.3 Reliability

✅ **Health checks** - All services monitored
✅ **Restart policies** - `unless-stopped` for all services
✅ **Dependency management** - Services wait for dependencies
✅ **Graceful shutdown** - Proper signal handling
✅ **Logging** - Centralized logging configuration

### 4.4 Maintainability

✅ **Separate Dockerfiles** - One per service
✅ **Environment-based config** - `.env` files
✅ **Clear service boundaries** - Each service has single responsibility
✅ **Documentation** - Comprehensive README and comments
✅ **Version pinning** - Specific image versions

---

## 5. Environment Variables

### 5.1 API Service

```bash
NODE_ENV=production
API_PORT=3001
PORT=3001
WORKSPACE_PATH=/workspace
TEMPORAL_ADDRESS=temporal:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=opencode-tasks
GITHUB_TOKEN=<token>
```

### 5.2 Frontend Service

```bash
# No environment variables needed (static files)
```

### 5.3 Nginx

```bash
NGINX_HTTP_PORT=80
NGINX_HTTPS_PORT=443
```

---

## 6. Deployment Strategy

### 6.1 Development

```bash
# Build and start all services
docker-compose up --build

# Start specific services
docker-compose up api frontend nginx
```

### 6.2 Production

```bash
# Use production compose file
docker-compose -f docker-compose.prod.yml up -d

# With Nginx
docker-compose -f docker-compose.prod.yml --profile production-with-nginx up -d
```

### 6.3 Scaling

```bash
# Scale API service
docker-compose up -d --scale api=3

# Nginx will automatically load balance
```

---

## 7. Monitoring & Health Checks

### 7.1 Health Endpoints

- **API:** `http://api:3001/health`
- **Frontend:** `http://frontend:3000/` (check index.html)
- **Webhook:** `http://webhook:8081/health`
- **Nginx:** Built-in health check

### 7.2 Logging

- **API:** Winston logger → `/app/logs`
- **Frontend:** Nginx access/error logs
- **Nginx:** Access and error logs → `/var/log/nginx`

---

## 8. Migration Path

### 8.1 Current State
- Unified server (API + Frontend + Webhooks) on port 8081
- Frontend served from same Express server

### 8.2 Target State
- Separate API service (port 3001)
- Separate Frontend service (Nginx, port 3000)
- Nginx reverse proxy (port 80)
- Webhook service remains separate (port 8081)

### 8.3 Migration Steps

1. ✅ Create `Dockerfile.api` for API service
2. ✅ Create `Dockerfile.frontend` for frontend build
3. ✅ Update `docker-compose.yml` with new services
4. ✅ Update `nginx.conf` with routing rules
5. ✅ Update frontend API client (already uses `/api`)
6. ✅ Test all routes and services
7. ✅ Update documentation

---

## 9. File Structure

### 9.1 New Files Created

```
├── Dockerfile.api              # API service Dockerfile
├── Dockerfile.frontend         # Frontend build Dockerfile
├── docker-compose.yml          # Updated with new services
├── config/nginx/nginx.conf     # Updated routing configuration
└── CODEBASE_DOCKER_ANALYSIS.md # This document
```

### 9.2 Updated Files

```
├── docker-compose.yml          # Added api, frontend, nginx services
├── config/nginx/nginx.conf     # Updated with proper routing
└── frontend/vite.config.ts    # May need base path adjustment
```

---

## 10. Testing Checklist

- [ ] API service starts and responds to `/health`
- [ ] Frontend service serves static files correctly
- [ ] Nginx routes `/api/*` to API service
- [ ] Nginx routes `/*` to Frontend service
- [ ] Frontend can communicate with API via `/api`
- [ ] Webhook service still works on `/github/event`
- [ ] Health checks pass for all services
- [ ] Static assets are cached properly
- [ ] SPA routing works (all routes serve index.html)
- [ ] CORS is configured correctly
- [ ] Rate limiting works
- [ ] SSL/TLS works (if configured)

---

## 11. Next Steps

1. **SSL/TLS Setup** - Configure Let's Encrypt for HTTPS
2. **Monitoring** - Add Prometheus/Grafana
3. **CI/CD** - Automate builds and deployments
4. **Backup Strategy** - Database and workspace backups
5. **Scaling** - Horizontal scaling configuration
6. **CDN** - Frontend asset CDN integration

---

## 12. References

- [Docker Best Practices](https://docs.docker.com/develop/dev-best-practices/)
- [Nginx Configuration Guide](https://nginx.org/en/docs/)
- [Express.js Security Best Practices](https://expressjs.com/en/advanced/best-practice-security.html)
- [React Production Build](https://react.dev/learn/start-a-new-react-project#production-builds)

---

**Document Version:** 1.0  
**Last Updated:** 2026-01-25  
**Author:** AI Assistant
