# Docker Compose Setup Guide

## Overview

This guide explains how to use the Docker Compose setup with separate API, Frontend, and Nginx services.

## Architecture

```
┌─────────────────┐
│   Nginx :80     │  ← Entry point
└────────┬────────┘
         │
         ├──► /api/*          → API Service (port 3001)
         ├──► /github/event   → Webhook Service (port 8081)
         ├──► /assets/*       → Frontend Service (port 3000)
         └──► /*              → Frontend Service (SPA)
```

## Services

### 1. API Service (`api`)
- **Port:** 3001 (internal)
- **Purpose:** RESTful API for management operations
- **Endpoints:**
  - `/api/auth/*` - Authentication
  - `/api/projects/*` - Project management
  - `/api/agents/*` - Agent management
  - `/api/workflows/*` - Workflow management
  - `/api/settings/*` - Settings management
  - `/health` - Health check

### 2. Frontend Service (`frontend`)
- **Port:** 3000 (internal)
- **Purpose:** Serves React application static files
- **Features:**
  - SPA routing support
  - Static asset caching
  - Gzip compression

### 3. Nginx Reverse Proxy (`nginx`)
- **Port:** 80 (exposed)
- **Purpose:** Routes HTTP traffic to appropriate services
- **Features:**
  - Load balancing
  - Rate limiting
  - Security headers
  - Request logging

### 4. Webhook Service (`webhook`)
- **Port:** 8081 (internal)
- **Purpose:** GitHub webhook handler
- **Endpoints:**
  - `/github/event` - GitHub webhook
  - `/health` - Health check

## Quick Start

### 1. Build and Start Services

```bash
# Build and start all services
docker-compose up --build

# Start in detached mode
docker-compose up -d --build

# Start only API, Frontend, and Nginx
docker-compose up api frontend nginx
```

### 2. Access the Application

- **Frontend UI:** http://localhost
- **API:** http://localhost/api
- **Health Check:** http://localhost/health
- **Webhook:** http://localhost/github/event

### 3. View Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f api
docker-compose logs -f frontend
docker-compose logs -f nginx
```

### 4. Stop Services

```bash
# Stop all services
docker-compose down

# Stop and remove volumes
docker-compose down -v
```

## Environment Variables

Create a `.env` file in the project root:

```bash
# Server Configuration
PORT=8081
API_PORT=3001
NGINX_HTTP_PORT=80

# GitHub Configuration
GITHUB_TOKEN=your_github_token
GITHUB_WEBHOOK_SECRET=your_webhook_secret

# Workspace Configuration
WORKSPACE_PATH=./workspaces/numrh-platform

# Temporal Configuration
TEMPORAL_ADDRESS=temporal:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=opencode-tasks

# Node Environment
NODE_ENV=production
```

## Development Workflow

### Rebuild After Code Changes

```bash
# Rebuild specific service
docker-compose build api
docker-compose up -d api

# Rebuild all services
docker-compose build
docker-compose up -d
```

### Frontend Development

For frontend development, you may want to run Vite dev server locally:

```bash
cd frontend
npm install
npm run dev
```

The dev server runs on `http://localhost:5173` and proxies API requests to `http://localhost/api`.

### API Development

For API development, you can run the API server locally:

```bash
npm install
npm run build
API_PORT=3001 node dist/src/api/index.js
```

## Production Deployment

### 1. Build Production Images

```bash
# Build all services
docker-compose build

# Tag images for registry
docker tag opencode-api:latest your-registry/opencode-api:latest
docker tag opencode-frontend:latest your-registry/opencode-frontend:latest
```

### 2. Use Production Compose File

```bash
docker-compose -f docker-compose.prod.yml up -d
```

### 3. SSL/TLS Setup (Optional)

1. Place SSL certificates in `config/nginx/ssl/`
2. Update `nginx.conf` to use HTTPS
3. Configure Let's Encrypt for automatic certificates

## Troubleshooting

### Service Won't Start

```bash
# Check service status
docker-compose ps

# Check logs
docker-compose logs api
docker-compose logs frontend
docker-compose logs nginx

# Check health
curl http://localhost/health
```

### API Not Responding

1. Check API service logs: `docker-compose logs api`
2. Verify API is running: `docker-compose ps api`
3. Test API directly: `curl http://localhost:3001/health` (if port exposed)
4. Check nginx routing: `docker-compose logs nginx`

### Frontend Not Loading

1. Check frontend build: `docker-compose logs frontend`
2. Verify frontend files exist: `docker-compose exec frontend ls /usr/share/nginx/html`
3. Check nginx routing: `docker-compose logs nginx`
4. Rebuild frontend: `docker-compose build frontend`

### Nginx Routing Issues

1. Check nginx config: `docker-compose exec nginx nginx -t`
2. View nginx logs: `docker-compose logs nginx`
3. Reload nginx: `docker-compose exec nginx nginx -s reload`

## Scaling

### Scale API Service

```bash
# Scale to 3 instances
docker-compose up -d --scale api=3

# Nginx will automatically load balance
```

### Resource Limits

Edit `docker-compose.yml` to set resource limits:

```yaml
services:
  api:
    deploy:
      resources:
        limits:
          cpus: '2'
          memory: 2G
        reservations:
          cpus: '0.5'
          memory: 512M
```

## Monitoring

### Health Checks

All services have health checks configured:

- **API:** `http://localhost/health`
- **Frontend:** `http://localhost/health` (via nginx)
- **Webhook:** `http://localhost/health` (via nginx)

### Logs

Logs are stored in:
- **API:** `./logs/` (mounted volume)
- **Frontend:** Nginx logs in container
- **Nginx:** `./logs/nginx/` (mounted volume)

## Best Practices

1. **Use Environment Variables** - Never hardcode secrets
2. **Health Checks** - All services have health endpoints
3. **Resource Limits** - Set appropriate CPU/memory limits
4. **Logging** - Centralize logs for easier debugging
5. **Security** - Keep images updated, use non-root users
6. **Backups** - Regularly backup database and workspace data

## Additional Resources

- [Docker Compose Documentation](https://docs.docker.com/compose/)
- [Nginx Documentation](https://nginx.org/en/docs/)
- [Codebase Analysis](./CODEBASE_DOCKER_ANALYSIS.md)

---

**Last Updated:** 2026-01-25
