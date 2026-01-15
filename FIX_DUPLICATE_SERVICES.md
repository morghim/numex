# Fix Duplicate Services / إصلاح الخدمات المكررة

## Problem / المشكلة

Both services are trying to run the same webhook server on port 8081:

1. **opencode-bridge.service** - ✅ Running successfully
2. **cursur-webhook.service** - ❌ Failing (port already in use)

Both run: `npm exec tsx src/webhook.ts` on port 8081

## Solution / الحل

### Option 1: Disable cursur-webhook (Recommended) / تعطيل cursur-webhook (موصى به)

Since `opencode-bridge` is the newer name and working, disable the old one:

```bash
# Stop and disable cursur-webhook
sudo systemctl stop cursur-webhook
sudo systemctl disable cursur-webhook

# Verify only opencode-bridge is running
systemctl status opencode-bridge
```

### Option 2: Remove cursur-webhook service / إزالة خدمة cursur-webhook

```bash
# Stop and disable
sudo systemctl stop cursur-webhook
sudo systemctl disable cursur-webhook

# Remove service file
sudo rm /etc/systemd/system/cursur-webhook.service

# Reload systemd
sudo systemctl daemon-reload
```

### Option 3: Keep only one service / الاحتفاظ بخدمة واحدة فقط

Choose which one to keep:
- **opencode-bridge** - Newer name, currently working
- **cursur-webhook** - Old name (can be removed)

## Current Status / الحالة الحالية

```
opencode-bridge.service    ✅ active (running)
cursur-webhook.service     ❌ activating (auto-restart) - FAILING
```

**Reason for failure:** Port 8081 is already in use by `opencode-bridge`

## Quick Fix / إصلاح سريع

```bash
# Disable the duplicate service
sudo systemctl stop cursur-webhook
sudo systemctl disable cursur-webhook

# Verify
systemctl status opencode-bridge
systemctl status cursur-webhook
```

## Service Comparison / مقارنة الخدمات

| Feature | opencode-bridge | cursur-webhook |
|---------|----------------|----------------|
| **Status** | ✅ Running | ❌ Failing |
| **Command** | `npm exec tsx src/webhook.ts` | `npm exec tsx src/webhook.ts` |
| **Port** | 8081 | 8081 |
| **Name** | Newer | Older |
| **Logging** | Default | Custom log file |

**Both are identical** - only the name is different!

## Recommendation / التوصية

**Keep:** `opencode-bridge.service`  
**Remove:** `cursur-webhook.service`

The `cursur-webhook` name is from the old "Cursor" branding. The project is now called "OpenCode GitHub Bridge", so `opencode-bridge` is the correct service name.
