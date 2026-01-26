# 🚀 Production Setup Complete - OpenCode GitHub Bridge

This document summarizes the complete production setup with Docker, GitHub Actions, and optimizations.

## ✅ What Has Been Created

### 1. Docker Configuration

#### Production-Optimized Dockerfiles
- **`Dockerfile`** - Multi-stage build for webhook server + UI
  - ✅ Alpine-based for minimal size
  - ✅ Non-root user for security
  - ✅ Health checks configured
  - ✅ Production dependencies only
  - ✅ Frontend built and bundled

- **`Dockerfile.worker`** - Optimized Temporal worker
  - ✅ Multi-stage build
  - ✅ Native module support (better-sqlite3)
  - ✅ Security hardened
  - ✅ Resource efficient

#### Docker Compose Files
- **`docker-compose.yml`** - Development environment
- **`docker-compose.prod.yml`** - Production environment with:
  - ✅ Resource limits (CPU/Memory)
  - ✅ Health checks for all services
  - ✅ Proper service dependencies
  - ✅ Volume management
  - ✅ Network isolation
  - ✅ Worker scaling (replicas)
  - ✅ Nginx reverse proxy (optional)

### 2. GitHub Actions Workflows

#### CI Pipeline (`.github/workflows/ci.yml`)
- ✅ Lint and type checking
- ✅ Run tests
- ✅ Build backend
- ✅ Build frontend
- ✅ Build Docker images
- ✅ Security scanning (Trivy)
- ✅ Multi-architecture support (amd64/arm64)

#### CD Pipeline (`.github/workflows/cd-production.yml`)
- ✅ Build and push to GitHub Container Registry
- ✅ Automated deployment to production
- ✅ Zero-downtime deployment
- ✅ Health checks after deployment
- ✅ Rollback capability
- ✅ Slack notifications (optional)

#### Docker Build (`.github/workflows/docker-build.yml`)
- ✅ Automated Docker image builds
- ✅ Multi-platform support
- ✅ GitHub Container Registry integration
- ✅ Vulnerability scanning
- ✅ Cache optimization

### 3. Nginx Configuration

**`config/nginx/nginx.conf`** - Production-grade reverse proxy:
- ✅ HTTP → HTTPS redirect
- ✅ SSL/TLS configuration
- ✅ Rate limiting (webhook, API endpoints)
- ✅ Connection limits
- ✅ Gzip compression
- ✅ Security headers
- ✅ Static asset caching
- ✅ Upstream load balancing
- ✅ Health check endpoints

### 4. Deployment Scripts

#### `scripts/deploy-production.sh`
- ✅ Zero-downtime deployment
- ✅ Automatic backups before deployment
- ✅ Database migration support
- ✅ Health checks
- ✅ Automatic rollback on failure
- ✅ Image cleanup

#### `scripts/monitor-health.sh`
- ✅ Check all service health
- ✅ Container status monitoring
- ✅ Resource usage monitoring
- ✅ Disk space checks
- ✅ Memory checks

#### `scripts/backup-production.sh`
- ✅ Database backups (compressed)
- ✅ Configuration backups
- ✅ Session data backups
- ✅ Log backups
- ✅ Automatic cleanup (retention policy)

#### `scripts/init-db.sh`
- ✅ Database initialization
- ✅ Performance tuning
- ✅ Extension setup (UUID, pg_stat_statements)
- ✅ Connection optimization

### 5. Configuration Files

#### `.env.production`
Complete production environment template with:
- ✅ Server configuration
- ✅ OpenCode settings
- ✅ GitHub integration
- ✅ Database credentials
- ✅ Temporal configuration
- ✅ Worker settings
- ✅ Security settings
- ✅ Monitoring configuration

### 6. Makefile

**Easy-to-use commands for all operations:**
```bash
make help              # Show all available commands
make deploy            # Deploy to production
make health            # Check service health
make logs              # View logs
make db-backup         # Backup database
make monitor           # Monitor resources
```

### 7. Documentation

#### `docs/PRODUCTION_DEPLOYMENT.md`
Comprehensive guide covering:
- ✅ Prerequisites
- ✅ Quick start guide
- ✅ Configuration details
- ✅ Deployment methods
- ✅ Monitoring & maintenance
- ✅ Troubleshooting
- ✅ Security best practices
- ✅ Performance optimization

---

## 🎯 Quick Start Guide

### Step 1: Prerequisites

```bash
# Ensure Docker and Docker Compose are installed
docker --version
docker-compose --version
```

### Step 2: Initial Setup

```bash
# Clone the repository
cd /home/github/opencode-github-bridge

# Initialize production environment
make init-prod

# Edit .env with your configuration
nano .env
```

### Step 3: Configure Secrets

Update `.env` with:
- `GITHUB_TOKEN` - Your GitHub Personal Access Token
- `GITHUB_WEBHOOK_SECRET` - Random secret for webhook verification
- `POSTGRES_PASSWORD` - Secure database password
- `MODEL` - AI model to use
- `PRODUCTION_DOMAIN` - Your domain name

### Step 4: Build and Deploy

```bash
# Build Docker images
make build-images

# Start all services
make up

# Check health
make health
```

### Step 5: Verify

```bash
# Check service status
docker-compose -f docker-compose.prod.yml ps

# Test health endpoint
curl http://localhost:8081/health

# View logs
make logs
```

---

## 📦 What Gets Deployed

### Services Running

1. **PostgreSQL** (`opencode-postgresql`)
   - Port: 5432
   - Database: temporal
   - Health checks configured

2. **Temporal Server** (`opencode-temporal`)
   - Port: 7233 (gRPC)
   - Port: 8088 (metrics)
   - Health checks configured

3. **Temporal UI** (`opencode-temporal-ui`)
   - Port: 8080
   - Web interface for workflow monitoring

4. **Temporal Worker** (`opencode-worker`)
   - Replicas: 2 (configurable)
   - Processes workflow tasks
   - Auto-scaling capable

5. **Webhook Server + UI** (`opencode-webhook`)
   - Port: 8081
   - Serves UI and handles webhooks
   - Health checks configured

6. **Nginx** (optional, `opencode-nginx`)
   - Port: 80 (HTTP)
   - Port: 443 (HTTPS)
   - Reverse proxy with SSL

### Volumes

- `postgres-data` - Database persistence
- `temporal-data` - Temporal workflow state
- `./workspace-snapshots` - Agent workspace backups
- `./logs` - Application logs
- `./data` - Session data

---

## 🔧 Configuration Options

### Resource Limits

Edit `docker-compose.prod.yml` to adjust:

```yaml
deploy:
  resources:
    limits:
      cpus: '2'        # Maximum CPU cores
      memory: 2G       # Maximum memory
    reservations:
      cpus: '0.5'      # Guaranteed CPU
      memory: 512M     # Guaranteed memory
```

### Worker Scaling

```bash
# Scale workers dynamically
docker-compose -f docker-compose.prod.yml up -d --scale temporal-worker=4

# Or set in .env
WORKER_REPLICAS=4
```

### Environment Variables

All configurable via `.env`:
- Server settings
- Database credentials
- API keys and secrets
- Feature flags
- Resource limits
- Monitoring settings

---

## 🔄 GitHub Actions CI/CD

### Automatic Deployment

**Trigger:** Push to `main` branch

**Process:**
1. Lint and type check
2. Run tests
3. Build Docker images
4. Push to GitHub Container Registry
5. SSH to production server
6. Pull latest images
7. Run migrations
8. Deploy with zero-downtime
9. Health checks
10. Notifications

### Required GitHub Secrets

Add in: `Settings` → `Secrets and variables` → `Actions`

```
SSH_PRIVATE_KEY          # SSH key for deployment
PRODUCTION_HOST          # Server IP or hostname
PRODUCTION_USER          # SSH username
PRODUCTION_DOMAIN        # Your domain
DEPLOY_PATH              # Deployment directory
SLACK_WEBHOOK_URL        # (optional) Notifications
```

### Manual Deployment

Go to: `Actions` → `CD - Deploy to Production` → `Run workflow`

---

## 📊 Monitoring & Maintenance

### Health Monitoring

```bash
# Manual check
make health

# Real-time monitoring
make monitor

# View logs
make logs
make logs-webhook
make logs-worker
```

### Automated Monitoring

Set up cron jobs:

```bash
# Health check every 5 minutes
*/5 * * * * /opt/opencode-github-bridge/scripts/monitor-health.sh

# Daily backup at 2 AM
0 2 * * * /opt/opencode-github-bridge/scripts/backup-production.sh

# Weekly cleanup
0 3 * * 0 /opt/opencode-github-bridge/scripts/cleanup-snapshots.sh
```

### Backups

```bash
# Manual backup
make db-backup

# Restore
make db-restore BACKUP_NAME=backup-20240124-120000

# List backups
ls -lh /opt/backups/opencode-github-bridge/
```

---

## 🔐 Security Features

### Built-in Security

- ✅ Non-root containers
- ✅ Read-only filesystems (where possible)
- ✅ Secret management via environment variables
- ✅ Rate limiting (nginx)
- ✅ Security headers (nginx)
- ✅ Webhook signature verification
- ✅ SSL/TLS support
- ✅ Network isolation
- ✅ Container resource limits

### Security Scanning

- ✅ Trivy vulnerability scanner (GitHub Actions)
- ✅ Automated security updates
- ✅ SARIF reports to GitHub Security tab

---

## 🚀 Performance Optimizations

### Docker

- ✅ Multi-stage builds (smaller images)
- ✅ Layer caching (faster builds)
- ✅ Alpine-based images (minimal size)
- ✅ Production dependencies only
- ✅ Build cache in GitHub Actions

### Database

- ✅ Connection pooling
- ✅ Memory optimization
- ✅ Query optimization
- ✅ Proper indexing
- ✅ WAL configuration

### Application

- ✅ Frontend built and minified
- ✅ Gzip compression (nginx)
- ✅ Static asset caching
- ✅ Keep-alive connections
- ✅ Worker process scaling

### Network

- ✅ HTTP/2 support
- ✅ Upstream keepalive
- ✅ Connection pooling
- ✅ Efficient routing

---

## 📈 Scaling Strategy

### Horizontal Scaling

```bash
# Scale workers
docker-compose -f docker-compose.prod.yml up -d --scale temporal-worker=4

# Or use environment variable
WORKER_REPLICAS=4 make restart
```

### Vertical Scaling

Edit resource limits in `docker-compose.prod.yml`:

```yaml
deploy:
  resources:
    limits:
      cpus: '4'
      memory: 8G
```

### Load Balancing

Nginx configured for:
- Load balancing across workers
- Health-based routing
- Least connections algorithm

---

## 🛠️ Common Tasks

### Update Application

```bash
# Pull latest changes
git pull origin main

# Rebuild and deploy
make update
```

### Check Logs

```bash
# All services
make logs

# Specific service
docker-compose -f docker-compose.prod.yml logs -f webhook
```

### Restart Service

```bash
# All services
make restart

# Specific service
docker-compose -f docker-compose.prod.yml restart webhook
```

### Clean Up

```bash
# Remove old images and containers
make clean

# Clean logs
make clean-logs

# Clean snapshots
make clean-snapshots
```

---

## 🔍 Troubleshooting

### Service Not Starting

```bash
# Check logs
make logs-webhook

# Check container status
docker ps -a

# Inspect container
docker inspect opencode-webhook
```

### High Resource Usage

```bash
# Monitor resources
make monitor

# Check disk space
df -h

# Check memory
free -h
```

### Database Issues

```bash
# Connect to database
docker exec -it opencode-postgresql psql -U temporal

# Check database size
docker exec opencode-postgresql psql -U temporal -c \
  "SELECT pg_size_pretty(pg_database_size('temporal'));"
```

---

## 📚 Additional Resources

### Documentation

- `docs/PRODUCTION_DEPLOYMENT.md` - Comprehensive deployment guide
- `docs/ARCHITECTURE.md` - System architecture
- `docs/DEPLOYMENT_GUIDE.md` - Original deployment notes
- `docs/SERVICE_SETUP.md` - Service configuration

### Scripts

- `scripts/deploy-production.sh` - Production deployment
- `scripts/monitor-health.sh` - Health monitoring
- `scripts/backup-production.sh` - Backup management
- `scripts/init-db.sh` - Database initialization

### Configuration

- `config/nginx/nginx.conf` - Nginx configuration
- `docker-compose.prod.yml` - Production compose file
- `.env.production` - Environment template

---

## ✅ Production Readiness Checklist

- [ ] Docker and Docker Compose installed
- [ ] `.env` file configured with secrets
- [ ] GitHub Personal Access Token created
- [ ] Webhook secret generated
- [ ] Database password set
- [ ] Domain name configured (if using)
- [ ] SSL certificates obtained (if using HTTPS)
- [ ] GitHub webhook configured
- [ ] Firewall rules configured
- [ ] Monitoring cron jobs set up
- [ ] Backup cron jobs set up
- [ ] GitHub Actions secrets configured
- [ ] Health checks passing
- [ ] Logs are accessible
- [ ] Backups tested

---

## 🎉 Summary

You now have a **production-ready** deployment with:

✅ **Optimized Docker setup** - Multi-stage builds, security hardened
✅ **CI/CD pipeline** - Automated testing and deployment
✅ **Zero-downtime deployments** - Rolling updates with health checks
✅ **Monitoring** - Health checks, logs, resource monitoring
✅ **Backups** - Automated database and configuration backups
✅ **Security** - Rate limiting, SSL, non-root containers
✅ **Performance** - Caching, compression, resource optimization
✅ **Scaling** - Worker replicas, resource limits
✅ **Documentation** - Comprehensive guides and runbooks

---

## 🚀 Next Steps

1. **Test the deployment:**
   ```bash
   make health
   curl http://localhost:8081/health
   ```

2. **Configure GitHub webhook:**
   - Repository → Settings → Webhooks
   - Add webhook URL: `https://your-domain.com/github/event`

3. **Set up monitoring:**
   ```bash
   # Add to crontab
   crontab -e
   */5 * * * * /opt/opencode-github-bridge/scripts/monitor-health.sh
   ```

4. **Test a deployment:**
   ```bash
   # Make a change
   git commit -m "Test deployment"
   git push origin main
   # Watch GitHub Actions
   ```

5. **Review logs:**
   ```bash
   make logs
   ```

---

**🎊 Production setup is complete and ready to use!**

For support, see the documentation in `/docs` or check the logs in `/logs`.
