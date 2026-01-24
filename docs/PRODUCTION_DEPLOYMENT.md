# Production Deployment Guide

Complete guide for deploying OpenCode GitHub Bridge to production with Docker and GitHub Actions.

## 📋 Table of Contents

- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Deployment Methods](#deployment-methods)
- [Monitoring & Maintenance](#monitoring--maintenance)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

### System Requirements

- **OS**: Linux (Ubuntu 20.04+ or similar)
- **CPU**: 4+ cores recommended
- **RAM**: 8GB+ recommended
- **Disk**: 50GB+ available space
- **Docker**: 20.10+
- **Docker Compose**: 2.0+

### Required Tools

```bash
# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" \
  -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Verify installation
docker --version
docker-compose --version
```

### Required Secrets

Generate and save these securely:

```bash
# GitHub Personal Access Token
# Go to: https://github.com/settings/tokens
# Scopes: repo, workflow, write:packages

# Webhook Secret (generate random string)
openssl rand -hex 32

# Session Secret
openssl rand -hex 32

# JWT Secret
openssl rand -hex 32

# PostgreSQL Password
openssl rand -hex 16
```

---

## Quick Start

### 1. Clone and Setup

```bash
# Clone repository
git clone https://github.com/your-org/opencode-github-bridge.git
cd opencode-github-bridge

# Initialize production environment
make init-prod

# Edit configuration
nano .env
```

### 2. Configure Environment

Edit `.env` with your actual values:

```bash
# Required: GitHub token
GITHUB_TOKEN=ghp_your_token_here

# Required: Webhook secret
GITHUB_WEBHOOK_SECRET=your_webhook_secret_here

# Required: Model configuration
MODEL=anthropic/claude-3-5-sonnet-20241022

# Required: Database password
POSTGRES_PASSWORD=your_secure_password_here

# Required: Domain (for production)
PRODUCTION_DOMAIN=your-domain.com
```

### 3. Build and Deploy

```bash
# Build Docker images
make build-images

# Start all services
make up

# Check health
make health
```

### 4. Verify Deployment

```bash
# Check service status
docker-compose -f docker-compose.prod.yml ps

# Test health endpoint
curl http://localhost:8081/health

# View logs
make logs
```

---

## Configuration

### Environment Variables

Complete list of configuration options in `.env`:

#### Server Configuration
```bash
NODE_ENV=production
PORT=8081
```

#### OpenCode Configuration
```bash
OPENCODE_SERVER_URL=http://localhost:8080
MODEL=anthropic/claude-3-5-sonnet-20241022
```

#### GitHub Configuration
```bash
GITHUB_TOKEN=ghp_xxxxx
GITHUB_WEBHOOK_SECRET=xxxxx
```

#### Database Configuration
```bash
POSTGRES_USER=temporal
POSTGRES_PASSWORD=xxxxx
POSTGRES_DB=temporal
POSTGRES_PORT=5432
```

#### Temporal Configuration
```bash
TEMPORAL_ADDRESS=temporal:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=opencode-tasks
```

#### Worker Configuration
```bash
WORKER_REPLICAS=2
```

#### Resource Limits

Edit `docker-compose.prod.yml` to adjust resource limits:

```yaml
deploy:
  resources:
    limits:
      cpus: '2'
      memory: 2G
    reservations:
      cpus: '0.5'
      memory: 512M
```

---

## Deployment Methods

### Method 1: Manual Deployment (Recommended for First Time)

```bash
# Step 1: Backup existing data (if upgrading)
make db-backup

# Step 2: Pull latest changes
git pull origin main

# Step 3: Build new images
make build-images

# Step 4: Deploy with zero-downtime
make deploy

# Step 5: Verify health
make health
```

### Method 2: Quick Deployment

```bash
# For quick updates without rebuilding
make deploy-quick
```

### Method 3: GitHub Actions (CI/CD)

#### Setup GitHub Secrets

Add these secrets to your GitHub repository:
- `Settings` → `Secrets and variables` → `Actions`

Required secrets:
- `SSH_PRIVATE_KEY`: SSH key for deployment server
- `PRODUCTION_HOST`: Server hostname or IP
- `PRODUCTION_USER`: SSH username
- `PRODUCTION_DOMAIN`: Your domain name
- `DEPLOY_PATH`: Deployment directory path
- `SLACK_WEBHOOK_URL`: (optional) For notifications

#### Automatic Deployment

Push to `main` branch triggers automatic deployment:

```bash
git add .
git commit -m "Update application"
git push origin main
```

GitHub Actions will:
1. ✅ Build and test code
2. ✅ Build Docker images
3. ✅ Push to GitHub Container Registry
4. ✅ Deploy to production server
5. ✅ Run health checks
6. ✅ Send notifications

#### Manual Deployment via GitHub Actions

Go to: `Actions` → `CD - Deploy to Production` → `Run workflow`

---

## Monitoring & Maintenance

### Health Monitoring

```bash
# Manual health check
make health

# Continuous monitoring
make monitor

# View specific service logs
make logs-webhook
make logs-worker
make logs-temporal
```

### Automated Health Checks

Create a cron job:

```bash
# Edit crontab
crontab -e

# Add health check every 5 minutes
*/5 * * * * /opt/opencode-github-bridge/scripts/monitor-health.sh >> /var/log/opencode-health.log 2>&1

# Add daily backup at 2 AM
0 2 * * * /opt/opencode-github-bridge/scripts/backup-production.sh >> /var/log/opencode-backup.log 2>&1
```

### Database Backups

```bash
# Manual backup
make db-backup

# Restore from backup
make db-restore BACKUP_NAME=backup-20240124-120000

# List available backups
ls -lh /opt/backups/opencode-github-bridge/
```

### Log Management

```bash
# View real-time logs
make logs

# View specific service
docker-compose -f docker-compose.prod.yml logs -f webhook

# Clean old logs
make clean-logs
```

### Snapshot Cleanup

```bash
# Clean old workspace snapshots
make clean-snapshots

# Or manually
npm run cleanup:snapshots
```

### System Maintenance

```bash
# Clean Docker resources
make clean

# Update system
make update

# Restart services
make restart
```

---

## Troubleshooting

### Service Won't Start

```bash
# Check logs
make logs-webhook

# Check container status
docker ps -a

# Check system resources
df -h
free -h
```

### High Memory Usage

```bash
# Check memory usage
docker stats

# Adjust resource limits in docker-compose.prod.yml
# Reduce WORKER_REPLICAS in .env
```

### Database Issues

```bash
# Check PostgreSQL logs
docker-compose -f docker-compose.prod.yml logs postgresql

# Connect to database
docker exec -it opencode-postgresql psql -U temporal

# Check database size
docker exec opencode-postgresql psql -U temporal -c "SELECT pg_size_pretty(pg_database_size('temporal'));"
```

### Webhook Not Receiving Events

1. **Check GitHub webhook settings:**
   - Go to repo `Settings` → `Webhooks`
   - Check Recent Deliveries
   - Verify webhook URL and secret

2. **Check webhook service:**
```bash
# Test locally
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -d '{"test": true}'

# Check logs
make logs-webhook
```

3. **Check network/firewall:**
```bash
# Verify port is open
sudo netstat -tulpn | grep 8081

# Test from outside
curl https://your-domain.com/health
```

### Performance Issues

```bash
# Check resource usage
make monitor

# Increase worker replicas
# Edit .env: WORKER_REPLICAS=4
make restart

# Scale specific service
docker-compose -f docker-compose.prod.yml up -d --scale temporal-worker=4
```

### SSL Certificate Issues

```bash
# Generate self-signed certificate (dev only)
make ssl-cert

# For production, use Let's Encrypt:
sudo apt install certbot
sudo certbot certonly --standalone -d your-domain.com
```

---

## Security Best Practices

### 1. Environment Variables
- ✅ Never commit `.env` files
- ✅ Use strong random passwords
- ✅ Rotate secrets regularly

### 2. Network Security
- ✅ Use HTTPS in production
- ✅ Configure firewall rules
- ✅ Use VPN for sensitive operations

### 3. Docker Security
- ✅ Run containers as non-root user (already configured)
- ✅ Use official base images
- ✅ Scan images for vulnerabilities
- ✅ Keep Docker updated

### 4. Access Control
- ✅ Use GitHub webhook secret
- ✅ Implement rate limiting (nginx configured)
- ✅ Monitor access logs

---

## Performance Optimization

### 1. Resource Allocation

```yaml
# Adjust in docker-compose.prod.yml
deploy:
  resources:
    limits:
      cpus: '4'      # Increase for better performance
      memory: 4G
```

### 2. Worker Scaling

```bash
# Scale workers based on load
WORKER_REPLICAS=4 make restart
```

### 3. Database Tuning

Already configured in `scripts/init-db.sh`:
- Connection pooling
- Memory optimization
- Query optimization
- Indexing

### 4. Caching

Nginx caching configured for:
- Static assets (1 year)
- API responses (configurable)

---

## Useful Commands Reference

```bash
# Deployment
make deploy              # Full deployment with zero-downtime
make deploy-quick        # Quick deployment (pull & restart)
make up                  # Start services
make down                # Stop services
make restart             # Restart services

# Monitoring
make health              # Health check all services
make monitor             # Real-time resource monitoring
make logs                # View all logs
make logs-webhook        # View webhook logs
make logs-worker         # View worker logs

# Maintenance
make db-backup           # Backup database
make clean               # Clean Docker resources
make clean-logs          # Clean old log files
make clean-snapshots     # Clean old snapshots

# Information
make info                # Show service information
make ps                  # Show running services
make check-env           # Verify environment configuration

# Development
make dev                 # Start development server
make build               # Build TypeScript & frontend
make test                # Run tests
```

---

## Support & Resources

- **Documentation**: `/docs` directory
- **GitHub Issues**: Report bugs and feature requests
- **Logs**: Check `/logs` directory
- **Backups**: Located in `/opt/backups/opencode-github-bridge`

---

## Next Steps

After deployment:

1. ✅ Configure GitHub webhooks
2. ✅ Set up monitoring alerts
3. ✅ Configure automated backups
4. ✅ Set up SSL certificates
5. ✅ Test webhook functionality
6. ✅ Review security settings
7. ✅ Document your specific configuration

---

**🎉 Production deployment complete!**

For additional help, see:
- `docs/DEPLOYMENT_GUIDE.md` - Detailed deployment guide
- `docs/ARCHITECTURE.md` - System architecture
- `docs/TROUBLESHOOTING.md` - Troubleshooting guide
