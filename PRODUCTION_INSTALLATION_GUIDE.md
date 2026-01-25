# Production Installation Guide / دليل تثبيت الإنتاج

## Quick Start / البدء السريع

### Method 1: Using Docker Compose (Recommended) / الطريقة 1: استخدام Docker Compose (موصى به)

```bash
# Step 1: Clone and navigate
git clone <repository-url>
cd opencode-github-bridge

# Step 2: Initialize production environment
make init-prod

# Step 3: Configure environment variables
nano .env
# Edit the .env file with your actual values:
# - GITHUB_TOKEN=your_token_here
# - GITHUB_WEBHOOK_SECRET=your_secret_here
# - MODEL=anthropic/claude-3-5-sonnet-20241022
# - POSTGRES_PASSWORD=your_secure_password

# Step 4: Build Docker images
make build-images

# Step 5: Start all services
make up

# Step 6: Check health
make health
```

### Method 2: Using Systemd Services / الطريقة 2: استخدام خدمات Systemd

```bash
# Step 1: Install dependencies
npm ci

# Step 2: Build the project
npm run build
npm run build:ui

# Step 3: Configure environment
cp .env.example .env
nano .env
# Configure all required variables

# Step 4: Install systemd services
sudo ./scripts/install-service.sh

# Step 5: Start services
sudo systemctl start cursur-webhook
sudo systemctl start gh-webhook-forward

# Step 6: Check status
sudo systemctl status cursur-webhook
```

### Method 3: Direct Start (Simple) / الطريقة 3: البدء المباشر (بسيط)

```bash
# Step 1: Install dependencies
npm ci

# Step 2: Build frontend
npm run build:ui

# Step 3: Configure environment
cp .env.example .env
nano .env

# Step 4: Start production server
npm run start:prod
# Or use the script directly:
bash START_PRODUCTION.sh
```

---

## Detailed Steps / الخطوات التفصيلية

### Prerequisites / المتطلبات الأساسية

#### System Requirements / متطلبات النظام
- **OS**: Linux (Ubuntu 20.04+ or similar)
- **CPU**: 4+ cores recommended
- **RAM**: 8GB+ recommended
- **Disk**: 50GB+ available space
- **Docker**: 20.10+ (for Docker method)
- **Docker Compose**: 2.0+ (for Docker method)
- **Node.js**: 18+ (for direct method)
- **npm/yarn**: Latest version

#### Required Tools Installation / تثبيت الأدوات المطلوبة

```bash
# Install Docker (if not installed)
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

---

### Step 1: Clone Repository / الخطوة 1: استنساخ المستودع

```bash
git clone <repository-url>
cd opencode-github-bridge
```

---

### Step 2: Configure Environment / الخطوة 2: إعداد البيئة

#### Generate Required Secrets / إنشاء الأسرار المطلوبة

```bash
# Generate webhook secret
openssl rand -hex 32

# Generate session secret
openssl rand -hex 32

# Generate JWT secret
openssl rand -hex 32

# Generate PostgreSQL password
openssl rand -hex 16
```

#### Create .env File / إنشاء ملف .env

```bash
# Copy example file
cp .env.example .env

# Edit configuration
nano .env
```

#### Required Environment Variables / متغيرات البيئة المطلوبة

```bash
# Server Configuration
PORT=8081
NODE_ENV=production
OPENCODE_SERVER_URL=http://localhost:8080

# GitHub Configuration
GITHUB_TOKEN=ghp_your_token_here
GITHUB_WEBHOOK_SECRET=your_webhook_secret_here

# Model Configuration
MODEL=anthropic/claude-3-5-sonnet-20241022

# Database Configuration (for Docker)
POSTGRES_USER=temporal
POSTGRES_PASSWORD=your_secure_password_here
POSTGRES_DB=temporal
POSTGRES_PORT=5432

# Temporal Configuration
TEMPORAL_ADDRESS=temporal:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=opencode-tasks

# Worker Configuration
WORKER_REPLICAS=2
```

---

### Step 3: Choose Installation Method / الخطوة 3: اختر طريقة التثبيت

#### Option A: Docker Compose (Recommended for Production) / الخيار أ: Docker Compose (موصى به للإنتاج)

**Advantages:**
- ✅ Isolated environment
- ✅ Easy scaling
- ✅ Automatic health checks
- ✅ Resource limits
- ✅ Easy updates

**Steps:**

```bash
# 1. Initialize production environment
make init-prod

# 2. Build Docker images
make build-images

# 3. Start all services
make up

# 4. Check service status
make ps

# 5. View logs
make logs

# 6. Health check
make health
```

**Services Started:**
- PostgreSQL database
- Temporal server
- Temporal UI (port 8080)
- Temporal workers (2 replicas)
- Webhook server + UI (port 8081)
- Nginx (optional, with profile)

#### Option B: Systemd Services / الخيار ب: خدمات Systemd

**Advantages:**
- ✅ Runs as system service
- ✅ Auto-start on boot
- ✅ Easy log management
- ✅ Process management

**Steps:**

```bash
# 1. Install dependencies
npm ci

# 2. Build project
npm run build
npm run build:ui

# 3. Install systemd services
sudo ./scripts/install-service.sh

# 4. Start services
sudo systemctl start cursur-webhook
sudo systemctl start gh-webhook-forward

# 5. Enable auto-start on boot
sudo systemctl enable cursur-webhook
sudo systemctl enable gh-webhook-forward

# 6. Check status
sudo systemctl status cursur-webhook
```

#### Option C: Direct Start / الخيار ج: البدء المباشر

**Advantages:**
- ✅ Simple setup
- ✅ Good for testing
- ✅ No Docker required

**Steps:**

```bash
# 1. Install dependencies
npm ci

# 2. Build frontend
npm run build:ui

# 3. Start server
npm run start:prod
# Or
bash START_PRODUCTION.sh
```

---

### Step 4: Verify Installation / الخطوة 4: التحقق من التثبيت

#### Health Check / فحص الصحة

```bash
# Using Makefile (Docker)
make health

# Or manually
curl http://localhost:8081/health
```

**Expected Response:**
```json
{
  "status": "healthy",
  "services": {
    "webhook": "running",
    "temporal": "connected",
    "database": "connected"
  }
}
```

#### Check Service Status / فحص حالة الخدمات

```bash
# Docker services
make ps
# Or
docker-compose -f docker-compose.prod.yml ps

# Systemd services
sudo systemctl status cursur-webhook
sudo systemctl status gh-webhook-forward
```

#### Test Endpoints / اختبار النقاط الطرفية

```bash
# Health endpoint
curl http://localhost:8081/health

# Webhook endpoint (test)
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -d '{"test": true}'

# UI endpoint
curl http://localhost:8081/
```

---

### Step 5: Configure GitHub Webhook / الخطوة 5: إعداد Webhook الخاص بـ GitHub

1. Go to your GitHub repository
2. Navigate to: `Settings` → `Webhooks` → `Add webhook`
3. Configure:
   - **Payload URL**: `https://your-domain.com/github/event`
   - **Content type**: `application/json`
   - **Secret**: (use your `GITHUB_WEBHOOK_SECRET`)
   - **Events**: Select `Issues` and `Issue comments`
4. Save webhook

---

### Step 6: Post-Installation / الخطوة 6: ما بعد التثبيت

#### Set Up Monitoring / إعداد المراقبة

```bash
# Create cron job for health monitoring
crontab -e

# Add this line (check every 5 minutes)
*/5 * * * * /path/to/opencode-github-bridge/scripts/monitor-health.sh >> /var/log/opencode-health.log 2>&1
```

#### Set Up Backups / إعداد النسخ الاحتياطي

```bash
# Create cron job for daily backups
crontab -e

# Add this line (backup at 2 AM daily)
0 2 * * * /path/to/opencode-github-bridge/scripts/backup-production.sh >> /var/log/opencode-backup.log 2>&1
```

#### Configure SSL (Production) / إعداد SSL (للإنتاج)

```bash
# Install Certbot
sudo apt install certbot

# Generate certificate
sudo certbot certonly --standalone -d your-domain.com

# Update nginx configuration to use SSL
```

---

## Useful Commands / الأوامر المفيدة

### Docker Commands / أوامر Docker

```bash
# Start services
make up

# Stop services
make down

# Restart services
make restart

# View logs
make logs
make logs-webhook
make logs-worker

# Check status
make ps

# Health check
make health

# Monitor resources
make monitor

# Clean up
make clean
```

### Systemd Commands / أوامر Systemd

```bash
# Start service
sudo systemctl start cursur-webhook

# Stop service
sudo systemctl stop cursur-webhook

# Restart service
sudo systemctl restart cursur-webhook

# Check status
sudo systemctl status cursur-webhook

# View logs
sudo journalctl -u cursur-webhook -f

# Enable auto-start
sudo systemctl enable cursur-webhook

# Disable auto-start
sudo systemctl disable cursur-webhook
```

---

## Troubleshooting / استكشاف الأخطاء

### Service Won't Start / الخدمة لا تبدأ

```bash
# Check logs
make logs-webhook
# Or
sudo journalctl -u cursur-webhook -n 50

# Check port availability
sudo lsof -i :8081

# Check Docker resources
docker stats
```

### Database Connection Issues / مشاكل اتصال قاعدة البيانات

```bash
# Check PostgreSQL logs
docker-compose -f docker-compose.prod.yml logs postgresql

# Test connection
docker exec -it opencode-postgresql psql -U temporal -d temporal
```

### Webhook Not Receiving Events / Webhook لا يستقبل الأحداث

1. Check GitHub webhook settings
2. Verify webhook URL is accessible
3. Check webhook secret matches
4. Review webhook delivery logs in GitHub
5. Check application logs: `make logs-webhook`

---

## Next Steps / الخطوات التالية

After successful installation:

1. ✅ Configure GitHub webhooks
2. ✅ Set up monitoring alerts
3. ✅ Configure automated backups
4. ✅ Set up SSL certificates
5. ✅ Test webhook functionality
6. ✅ Review security settings
7. ✅ Document your specific configuration

---

## Support / الدعم

For more information:
- **Production Deployment**: `docs/PRODUCTION_DEPLOYMENT.md`
- **Service Setup**: `docs/SERVICE_SETUP.md`
- **Architecture**: `docs/ARCHITECTURE.md`
- **Troubleshooting**: Check logs and documentation

---

**🎉 Production installation complete! / اكتمل تثبيت الإنتاج! 🎉**
