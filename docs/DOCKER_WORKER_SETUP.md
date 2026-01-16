# Docker Worker Setup / إعداد Worker في Docker

## Overview / نظرة عامة

This guide explains how to run the Temporal Worker as a Docker container using Docker Compose.

هذا الدليل يشرح كيفية تشغيل Temporal Worker كـ Docker container باستخدام Docker Compose.

---

## Prerequisites / المتطلبات

- Docker and Docker Compose installed
- Temporal server running (via docker-compose)
- Workspace path accessible from host

---

## Quick Start / البدء السريع

### 1. Build and Start Worker

```bash
# Build and start all services (including worker)
docker compose up -d --build temporal-worker

# Or start everything
docker compose up -d --build
```

### 2. Check Worker Status

```bash
# Check worker logs
docker compose logs -f temporal-worker

# Check worker status
docker compose ps temporal-worker
```

### 3. Stop Worker

```bash
docker compose stop temporal-worker
```

---

## Configuration / التكوين

### Environment Variables

Set these in `.env` file or `docker-compose.yml`:

```bash
# Workspace path (must match host path)
WORKSPACE_PATH=/home/github/numrh-platform

# Agent command (if available)
AGENT_CMD=/home/github/.local/bin/agent

# Temporal settings (defaults work)
TEMPORAL_ADDRESS=temporal:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=opencode-tasks
```

### Volume Mounts

The worker needs access to:

1. **Workspace Path**: Mounted at `/workspace` in container
   - Default: `${WORKSPACE_PATH:-/home/github/numrh-platform}:/workspace`
   - Must be writable for database operations

2. **Workspaces Directory**: For project databases
   - Mounted at `/app/workspaces`
   - Contains `.opencode/database.db` files

3. **Agent Command** (Optional): If agent CLI is on host
   - Uncomment volume mount in docker-compose.yml
   - Example: `- /home/github/.local/bin/agent:/usr/local/bin/agent:ro`

4. **GitHub CLI** (Optional): If gh CLI is on host
   - Uncomment volume mount in docker-compose.yml
   - Example: `- /usr/bin/gh:/usr/bin/gh:ro`

---

## Troubleshooting / استكشاف الأخطاء

### Worker Won't Start

1. **Check Temporal is healthy**:
   ```bash
   docker compose ps temporal
   ```

2. **Check worker logs**:
   ```bash
   docker compose logs temporal-worker
   ```

3. **Verify workspace path exists**:
   ```bash
   ls -la ${WORKSPACE_PATH:-/home/github/numrh-platform}
   ```

### Worker Can't Connect to Temporal

1. **Check network**:
   ```bash
   docker network inspect opencode-github-bridge_temporal-network
   ```

2. **Verify Temporal address**:
   ```bash
   docker compose exec temporal-worker ping temporal
   ```

### Worker Can't Access Workspace

1. **Check volume mount**:
   ```bash
   docker compose exec temporal-worker ls -la /workspace
   ```

2. **Verify permissions**:
   ```bash
   docker compose exec temporal-worker whoami
   ```

### Agent Command Not Found

If activities need agent CLI:

1. **Mount agent from host** (uncomment in docker-compose.yml):
   ```yaml
   volumes:
     - ${AGENT_CMD}:/usr/local/bin/agent:ro
   ```

2. **Or install agent in container** (modify Dockerfile.worker)

---

## Development / التطوير

### Rebuild Worker After Code Changes

```bash
# Rebuild and restart
docker compose up -d --build temporal-worker

# Or force rebuild
docker compose build --no-cache temporal-worker
docker compose up -d temporal-worker
```

### View Real-time Logs

```bash
docker compose logs -f temporal-worker
```

### Execute Commands in Worker Container

```bash
# Shell access
docker compose exec temporal-worker sh

# Run CLI commands
docker compose exec temporal-worker npm run cli task list
```

---

## Production Considerations / اعتبارات الإنتاج

1. **Resource Limits**: Add to docker-compose.yml:
   ```yaml
   deploy:
     resources:
       limits:
         cpus: '1'
         memory: 2G
   ```

2. **Logging**: Configure log driver:
   ```yaml
   logging:
     driver: "json-file"
     options:
       max-size: "10m"
       max-file: "3"
   ```

3. **Health Checks**: Already configured, monitor:
   ```bash
   docker compose ps
   ```

4. **Multiple Workers**: Scale workers:
   ```bash
   docker compose up -d --scale temporal-worker=3
   ```

---

## Service Dependencies / تبعيات الخدمات

The worker depends on:
- `temporal` (must be healthy)
- `postgresql` (via temporal)

Start order:
1. postgresql
2. temporal (waits for postgresql)
3. temporal-worker (waits for temporal healthy)

---

## Files Created / الملفات المُنشأة

- `Dockerfile.worker` - Worker container image
- `.dockerignore` - Files excluded from build
- `docker-compose.yml` - Updated with worker service

---

## Notes / ملاحظات

- Worker runs as root in container (consider adding user)
- Workspace path must be accessible from host
- Agent CLI and GitHub CLI are optional (mount from host if needed)
- Worker automatically restarts on failure (`restart: unless-stopped`)
