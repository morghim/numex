# ⚡ Quick Production Guide

**Ultra-fast guide to get OpenCode GitHub Bridge running in production.**

---

## 🚀 5-Minute Quick Start

### Step 1: Setup (1 minute)

```bash
cd /home/github/opencode-github-bridge

# Copy production environment
cp .env.production .env

# Edit with your secrets
nano .env
```

**Required secrets:**
```bash
GITHUB_TOKEN=ghp_xxxxx                              # Get from GitHub settings
GITHUB_WEBHOOK_SECRET=$(openssl rand -hex 32)       # Generate random
POSTGRES_PASSWORD=$(openssl rand -hex 16)            # Generate random
MODEL=anthropic/claude-3-5-sonnet-20241022          # Or your preferred model
```

### Step 2: Build (2 minutes)

```bash
# Build Docker images
make build-images
```

### Step 3: Deploy (2 minutes)

```bash
# Start all services
make up

# Wait for services to start
sleep 15

# Check health
make health
```

**✅ Done! Services running at:**
- **UI**: http://localhost:8081
- **Temporal UI**: http://localhost:8080
- **Health**: http://localhost:8081/health

---

## 📋 Essential Commands

```bash
# Deployment
make up                  # Start all services
make down                # Stop all services
make restart             # Restart services
make deploy              # Full production deployment

# Monitoring
make health              # Check service health
make logs                # View all logs
make logs-webhook        # View webhook logs
make monitor             # Real-time resource usage

# Maintenance
make db-backup           # Backup database
make clean               # Clean Docker resources
make update              # Update and redeploy
```

---

## 🔧 Configuration Files

| File | Purpose |
|------|---------|
| `.env` | Environment variables and secrets |
| `docker-compose.prod.yml` | Production service configuration |
| `Dockerfile` | Webhook server + UI image |
| `Dockerfile.worker` | Temporal worker image |
| `config/nginx/nginx.conf` | Nginx reverse proxy config |

---

## 🏥 Health Checks

### Quick Health Check
```bash
curl http://localhost:8081/health
```

**Expected response:**
```json
{
  "status": "healthy",
  "services": {
    "webhook": "ok",
    "temporal": "ok",
    "database": "ok"
  }
}
```

### Full Health Check
```bash
make health
```

---

## 🔄 CI/CD with GitHub Actions

### Setup (One-time)

Add secrets to GitHub: `Settings` → `Secrets and variables` → `Actions`

```
SSH_PRIVATE_KEY       # Your SSH private key
PRODUCTION_HOST       # Server IP or hostname
PRODUCTION_USER       # SSH username (e.g., "github")
PRODUCTION_DOMAIN     # Your domain
DEPLOY_PATH           # /opt/opencode-github-bridge
```

### Usage

**Automatic:** Push to `main` branch
```bash
git add .
git commit -m "Deploy changes"
git push origin main
```

**Manual:** GitHub → Actions → "CD - Deploy to Production" → Run workflow

---

## 📊 Monitoring Setup

### Automated Health Checks

```bash
# Add to crontab
crontab -e

# Health check every 5 minutes
*/5 * * * * /opt/opencode-github-bridge/scripts/monitor-health.sh >> /var/log/opencode-health.log 2>&1

# Daily backup at 2 AM
0 2 * * * /opt/opencode-github-bridge/scripts/backup-production.sh >> /var/log/opencode-backup.log 2>&1
```

### View Logs

```bash
# Real-time logs
make logs

# Specific service
make logs-webhook
make logs-worker
make logs-temporal

# Or directly with Docker
docker-compose -f docker-compose.prod.yml logs -f webhook
```

---

## 🔐 GitHub Webhook Configuration

### 1. Go to Repository Settings
```
https://github.com/your-org/your-repo/settings/hooks
```

### 2. Add Webhook

- **Payload URL**: `https://your-domain.com/github/event`
- **Content type**: `application/json`
- **Secret**: (from your `.env` file: `GITHUB_WEBHOOK_SECRET`)
- **Events**: Select "Issues" and "Issue comments"
- **Active**: ✅ Checked

### 3. Test

Create a test issue with comment:
```
/opencode help
```

Bot should respond within 10-20 seconds.

---

## 🛠️ Troubleshooting

### Service Won't Start

```bash
# Check status
docker-compose -f docker-compose.prod.yml ps

# View logs
make logs-webhook

# Check resources
df -h
free -h
```

### Webhook Not Working

```bash
# Test locally
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -d '{"test": true}'

# Check GitHub webhook deliveries
# Go to: Settings → Webhooks → Recent Deliveries
```

### Database Issues

```bash
# Check PostgreSQL
docker exec opencode-postgresql psql -U temporal -c "SELECT 1"

# View database logs
make logs | grep postgresql
```

### High Resource Usage

```bash
# Check usage
make monitor

# Scale down workers
WORKER_REPLICAS=1 make restart

# Reduce resource limits in docker-compose.prod.yml
```

---

## 📈 Scaling

### Scale Workers

```bash
# Temporarily (until restart)
docker-compose -f docker-compose.prod.yml up -d --scale temporal-worker=4

# Permanently (edit .env)
WORKER_REPLICAS=4
make restart
```

### Adjust Resources

Edit `docker-compose.prod.yml`:

```yaml
temporal-worker:
  deploy:
    resources:
      limits:
        cpus: '4'
        memory: 8G
      reservations:
        cpus: '1'
        memory: 2G
    replicas: 4
```

---

## 🔄 Update Deployment

```bash
# Pull latest changes
git pull origin main

# Rebuild and deploy
make update

# Or manually
make build-images
make deploy
```

---

## 💾 Backups

### Manual Backup

```bash
make db-backup
```

**Location:** `/opt/backups/opencode-github-bridge/backup-YYYYMMDD-HHMMSS/`

### Restore Backup

```bash
# List backups
ls -lh /opt/backups/opencode-github-bridge/

# Restore specific backup
make db-restore BACKUP_NAME=backup-20240124-120000
```

---

## 🔒 Security Checklist

- [ ] Strong passwords in `.env`
- [ ] GitHub webhook secret configured
- [ ] SSL/TLS certificates (if public)
- [ ] Firewall rules configured
- [ ] Non-root containers (default)
- [ ] Rate limiting enabled (nginx)
- [ ] Regular backups scheduled
- [ ] Monitoring alerts set up

---

## 📚 More Information

| Document | Description |
|----------|-------------|
| `PRODUCTION_SETUP_COMPLETE.md` | Complete setup overview |
| `docs/PRODUCTION_DEPLOYMENT.md` | Detailed deployment guide |
| `docs/ARCHITECTURE.md` | System architecture |
| `Makefile` | All available commands |

---

## 🆘 Quick Help

```bash
# Show all commands
make help

# Check configuration
make check-env

# Service info
make info

# View running containers
make ps
```

---

## ✅ Verification Checklist

After deployment, verify:

- [ ] All services running: `make ps`
- [ ] Health check passes: `make health`
- [ ] UI accessible: http://localhost:8081
- [ ] Temporal UI accessible: http://localhost:8080
- [ ] Webhook endpoint responds: `curl http://localhost:8081/health`
- [ ] Logs show no errors: `make logs`
- [ ] GitHub webhook configured
- [ ] Test webhook working (create test issue)

---

## 🎯 Production Checklist

Before going to production:

- [ ] Domain name configured
- [ ] SSL certificates installed
- [ ] Environment variables set
- [ ] GitHub webhook configured
- [ ] Monitoring cron jobs added
- [ ] Backup cron jobs added
- [ ] Firewall rules configured
- [ ] Resource limits set appropriately
- [ ] Tested deployment process
- [ ] Documented custom configuration

---

## 📞 Support

- **Documentation**: `/docs` directory
- **Logs**: `make logs` or `/logs` directory
- **Health**: `make health`
- **GitHub Issues**: Report bugs and feature requests

---

**🎉 You're ready for production!**

Test everything, then push to production:
```bash
make deploy
```
