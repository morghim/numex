# How to Stop Services / كيفية إيقاف الخدمات

## Method 1: Stop Process Directly / الطريقة 1: إيقاف العملية مباشرة

### Stop Webhook Server:
```bash
# Find and kill webhook process
pkill -f "tsx src/webhook.ts"

# Or more specific
pkill -f "npm.*webhook"

# Verify it's stopped
ps aux | grep webhook | grep -v grep
```

### Stop GitHub Webhook Forwarder:
```bash
# Stop gh webhook forward
pkill -f "gh webhook forward"

# Verify
ps aux | grep "gh webhook" | grep -v grep
```

## Method 2: Stop Systemd Service / الطريقة 2: إيقاف خدمة Systemd

### Stop cursur-webhook service:
```bash
sudo systemctl stop cursur-webhook
sudo systemctl status cursur-webhook
```

### Stop opencode-bridge service:
```bash
sudo systemctl stop opencode-bridge
sudo systemctl status opencode-bridge
```

### Stop gh-webhook-forward service:
```bash
sudo systemctl stop gh-webhook-forward
sudo systemctl status gh-webhook-forward
```

## Method 3: Stop All Related Processes / الطريقة 3: إيقاف جميع العمليات ذات الصلة

```bash
# Stop all webhook-related processes
pkill -f "tsx.*webhook"
pkill -f "npm.*webhook"
pkill -f "gh webhook forward"

# Verify all stopped
ps aux | grep -E "webhook|opencode" | grep -v grep
```

## Method 4: Stop by Port / الطريقة 4: إيقاف حسب المنفذ

```bash
# Find process using port 8081
lsof -i :8081

# Kill process by PID (replace PID with actual process ID)
kill -9 <PID>

# Or kill all processes on port 8081
fuser -k 8081/tcp
```

## Quick Stop Script / سكريبت إيقاف سريع

Create a file `stop-services.sh`:

```bash
#!/bin/bash

echo "🛑 Stopping webhook services..."

# Stop webhook server
pkill -f "tsx src/webhook.ts" && echo "✅ Webhook server stopped" || echo "ℹ️ Webhook server not running"

# Stop npm webhook
pkill -f "npm.*webhook" && echo "✅ NPM webhook stopped" || echo "ℹ️ NPM webhook not running"

# Stop gh webhook forward
pkill -f "gh webhook forward" && echo "✅ GH webhook forward stopped" || echo "ℹ️ GH webhook forward not running"

# Stop systemd services (if running as root)
if systemctl is-active --quiet cursur-webhook 2>/dev/null; then
    sudo systemctl stop cursur-webhook && echo "✅ Systemd service stopped"
fi

echo "✅ All services stopped"
```

Make it executable:
```bash
chmod +x stop-services.sh
./stop-services.sh
```

## Verify Services Stopped / التحقق من إيقاف الخدمات

```bash
# Check if any webhook processes are running
ps aux | grep -E "webhook|opencode" | grep -v grep

# Check if port 8081 is free
lsof -i :8081

# Check systemd services status
systemctl status cursur-webhook
systemctl status opencode-bridge
systemctl status gh-webhook-forward
```

## Disable Services (Prevent Auto-Start) / تعطيل الخدمات (منع البدء التلقائي)

```bash
# Disable systemd services
sudo systemctl disable cursur-webhook
sudo systemctl disable opencode-bridge
sudo systemctl disable gh-webhook-forward
```

## Restart Services / إعادة تشغيل الخدمات

```bash
# Restart systemd service
sudo systemctl restart cursur-webhook

# Or start manually
cd /home/github/opencode-github-bridge
npm run webhook
```
