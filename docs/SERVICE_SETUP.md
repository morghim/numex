# Systemd Service Setup / إعداد خدمة Systemd

## Overview / نظرة عامة

This guide explains how to install and manage the Cursor Agent GitHub Bridge webhook as a systemd service that runs automatically on system startup.

هذا الدليل يشرح كيفية تثبيت وإدارة webhook الخاص بـ Cursor Agent GitHub Bridge كخدمة systemd تعمل تلقائياً عند بدء التشغيل.

---

## Files Created / الملفات المُنشأة

1. **`cursur-webhook.service`** - Webhook server systemd service file
2. **`gh-webhook-forward.service`** - GitHub webhook forward systemd service file
3. **`install-service.sh`** - Installation script (installs both services)

---

## Installation / التثبيت

### Option 1: Using the Installation Script (Recommended)

```bash
cd /home/github/opencode-github-bridge
sudo ./install-service.sh
```

This script will:
- Install **cursur-webhook** service (webhook server)
- Install **gh-webhook-forward** service (GitHub webhook forward)
- Copy service files to `/etc/systemd/system/`
- Reload systemd daemon
- Enable both services to start on boot
- Start both services immediately

**Note:** The `gh-webhook-forward` service depends on `cursur-webhook` and will start after it.

### Option 2: Manual Installation

```bash
# 1. Copy service files
sudo cp /home/github/opencode-github-bridge/cursur-webhook.service /etc/systemd/system/
sudo cp /home/github/opencode-github-bridge/gh-webhook-forward.service /etc/systemd/system/

# 2. Reload systemd
sudo systemctl daemon-reload

# 3. Enable services to start on boot
sudo systemctl enable cursur-webhook.service
sudo systemctl enable gh-webhook-forward.service

# 4. Start the services
sudo systemctl start cursur-webhook.service
sudo systemctl start gh-webhook-forward.service

# 5. Check status
sudo systemctl status cursur-webhook.service
sudo systemctl status gh-webhook-forward.service
```

---

## Service Management Commands / أوامر إدارة الخدمة

### Check Service Status
```bash
# Webhook server
sudo systemctl status cursur-webhook

# GitHub webhook forward
sudo systemctl status gh-webhook-forward

# Both services
sudo systemctl status cursur-webhook gh-webhook-forward
```

### Start Services
```bash
sudo systemctl start cursur-webhook
sudo systemctl start gh-webhook-forward
```

### Stop Services
```bash
sudo systemctl stop cursur-webhook
sudo systemctl stop gh-webhook-forward
```

### Restart Services
```bash
sudo systemctl restart cursur-webhook
sudo systemctl restart gh-webhook-forward
```

### View Logs (Real-time)
```bash
# Webhook server logs
sudo journalctl -u cursur-webhook -f

# GitHub forward logs
sudo journalctl -u gh-webhook-forward -f

# Both services
sudo journalctl -u cursur-webhook -u gh-webhook-forward -f
```

### View Recent Logs
```bash
sudo journalctl -u cursur-webhook -n 100
sudo journalctl -u gh-webhook-forward -n 100
```

### Disable Auto-start on Boot
```bash
sudo systemctl disable cursur-webhook
sudo systemctl disable gh-webhook-forward
```

### Enable Auto-start on Boot
```bash
sudo systemctl enable cursur-webhook
sudo systemctl enable gh-webhook-forward
```

---

## Configuration / الإعداد

### Environment Variables

The service uses these environment variables (set in the service file):

- `PORT=8081` - Webhook server port
- `WORKSPACE_PATH=/home/github/numrh-platform` - Agent workspace directory
- `SESSIONS_FILE=/home/github/opencode-github-bridge/sessions.json` - Sessions storage file

### Customizing Configuration

1. Edit the service file:
   ```bash
   sudo nano /etc/systemd/system/cursur-webhook.service
   ```

2. Modify the `Environment=` lines

3. Reload and restart:
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl restart cursur-webhook
   ```

### Using .env File

You can also create a `.env` file in the project directory:
```bash
cd /home/github/opencode-github-bridge
nano .env
```

Add variables like:
```
PORT=8081
WORKSPACE_PATH=/home/github/numrh-platform
SESSIONS_FILE=/home/github/opencode-github-bridge/sessions.json
```

The service will automatically load this file if it exists.

---

## Logs / السجلات

### Service Logs (systemd)
```bash
sudo journalctl -u cursur-webhook -f
```

### Application Logs
The services also write to:
```
/home/github/opencode-github-bridge/webhook.log              # Webhook server logs
/home/github/opencode-github-bridge/gh-webhook-forward.log    # GitHub forward logs
```

View with:
```bash
# Webhook server logs
tail -f /home/github/opencode-github-bridge/webhook.log

# GitHub forward logs
tail -f /home/github/opencode-github-bridge/gh-webhook-forward.log
```

---

## Troubleshooting / استكشاف الأخطاء

### Service Won't Start

1. Check service status:
   ```bash
   sudo systemctl status cursur-webhook
   ```

2. Check logs:
   ```bash
   sudo journalctl -u cursur-webhook -n 50
   ```

3. Verify npm/tsx is available:
   ```bash
   source /home/github/.nvm/nvm.sh
   npm exec tsx --version
   ```

### Service Keeps Restarting

1. Check for errors:
   ```bash
   sudo journalctl -u cursur-webhook -n 100 | grep -i error
   ```

2. Check if port is already in use:
   ```bash
   sudo lsof -i :8081
   ```

3. Verify file permissions:
   ```bash
   ls -la /home/github/opencode-github-bridge/
   ```

### Service Not Starting on Boot

1. Verify it's enabled:
   ```bash
   sudo systemctl is-enabled cursur-webhook
   ```

2. Re-enable:
   ```bash
   sudo systemctl enable cursur-webhook
   ```

---

## Uninstallation / إلغاء التثبيت

```bash
# Stop and disable services
sudo systemctl stop cursur-webhook gh-webhook-forward
sudo systemctl disable cursur-webhook gh-webhook-forward

# Remove service files
sudo rm /etc/systemd/system/cursur-webhook.service
sudo rm /etc/systemd/system/gh-webhook-forward.service

# Reload systemd
sudo systemctl daemon-reload
sudo systemctl reset-failed
```

## Service Dependencies / تبعيات الخدمات

The `gh-webhook-forward` service depends on `cursur-webhook`:
- `gh-webhook-forward` will start **after** `cursur-webhook` is running
- If `cursur-webhook` stops, `gh-webhook-forward` will also stop
- Both services restart automatically if they crash

---

## Service File Locations / مواقع ملفات الخدمة

### Cursur Webhook Service
- **Source:** `/home/github/opencode-github-bridge/cursur-webhook.service`
- **Installed:** `/etc/systemd/system/cursur-webhook.service`

### GitHub Webhook Forward Service
- **Source:** `/home/github/opencode-github-bridge/gh-webhook-forward.service`
- **Installed:** `/etc/systemd/system/gh-webhook-forward.service`

---

## Notes / ملاحظات

### Cursur Webhook Service
- Runs as user `github`
- Automatically restarts if it crashes (after 10 seconds)
- Logs are written to both systemd journal and `webhook.log` file
- Loads nvm to access npm/node from nvm installation
- Listens on port 8081

### GitHub Webhook Forward Service
- Runs as user `github`
- Automatically restarts if it crashes (after 10 seconds)
- Logs are written to both systemd journal and `gh-webhook-forward.log` file
- Forwards webhook events from `morghim/numrh-platform` repository
- Forwards `issues` and `issue_comment` events
- Sends events to `http://localhost:8081/github/event`
- Requires GitHub CLI (`gh`) to be installed and authenticated
