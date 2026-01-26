# Run Service on Port / تشغيل الخدمة على منفذ

## Current Configuration / الإعدادات الحالية

- **Default Port**: `8081`
- **Config File**: `src/config/index.ts`
- **Environment Variable**: `PORT` (from `.env` or system)

## How to Run on Specific Port / كيفية التشغيل على منفذ محدد

### Method 1: Environment Variable / الطريقة 1: متغير البيئة

```bash
# Run on port 8081 (default)
PORT=8081 npm run webhook

# Run on custom port (e.g., 3000)
PORT=3000 npm run webhook

# Run on custom port (e.g., 9000)
PORT=9000 npm run webhook
```

### Method 2: Update .env File / الطريقة 2: تحديث ملف .env

```bash
# Edit .env file
nano .env

# Add or update:
PORT=8081

# Then run
npm run webhook
```

### Method 3: Export Environment Variable / الطريقة 3: تصدير متغير البيئة

```bash
# Set port for current session
export PORT=8081
npm run webhook

# Or in one line
export PORT=8081 && npm run webhook
```

### Method 4: Run in Background / الطريقة 4: التشغيل في الخلفية

```bash
# Run on port 8081 in background
PORT=8081 nohup npm run webhook > webhook.log 2>&1 &

# Check if running
curl http://localhost:8081/health
```

## Check Port Availability / التحقق من توفر المنفذ

```bash
# Check if port is in use
lsof -i :8081

# Or
netstat -tuln | grep 8081

# Or
ss -tuln | grep 8081
```

## Change Port in Code / تغيير المنفذ في الكود

Edit `src/config/index.ts`:
```typescript
port: parseInt(process.env.PORT || '8081', 10),  // Change default here
```

## Update Systemd Service / تحديث خدمة Systemd

Edit service file:
```bash
sudo nano /etc/systemd/system/opencode-bridge.service
```

Add or update:
```ini
Environment=PORT=8081
```

Then reload:
```bash
sudo systemctl daemon-reload
sudo systemctl restart opencode-bridge
```

## Quick Start Commands / أوامر البدء السريع

```bash
# Stop existing service
./stop-services.sh

# Run on default port (8081)
npm run webhook

# Run on custom port
PORT=3000 npm run webhook

# Run in background
PORT=8081 nohup npm run webhook > webhook.log 2>&1 &

# Check status
curl http://localhost:8081/health
```

## Verify Service is Running / التحقق من تشغيل الخدمة

```bash
# Check process
ps aux | grep webhook | grep -v grep

# Check port
lsof -i :8081

# Test health endpoint
curl http://localhost:8081/health

# Test webhook endpoint
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{"zen":"test"}'
```

## Common Ports / المنافذ الشائعة

- **8081** - Default webhook port
- **3000** - Common development port
- **8080** - Alternative webhook port
- **9000** - Alternative port

## Troubleshooting / استكشاف الأخطاء

### Port Already in Use / المنفذ مستخدم بالفعل

```bash
# Find process using port
lsof -i :8081

# Kill process
kill -9 <PID>

# Or use different port
PORT=3000 npm run webhook
```

### Permission Denied / رفض الصلاحيات

```bash
# Use port > 1024 (no sudo needed)
PORT=8081 npm run webhook

# Or use sudo for port < 1024
sudo PORT=80 npm run webhook
```
