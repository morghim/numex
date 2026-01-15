# Service Update Guide / دليل تحديث الخدمة

## Service Files Updated / ملفات الخدمة المحدثة

After code reorganization and adding workspace permissions, the service files have been updated.

بعد إعادة تنظيم الكود وإضافة صلاحيات workspace، تم تحديث ملفات الخدمة.

## Changes Made / التغييرات المطبقة

### 1. `cursur-webhook.service`
- ✅ Updated to use `src/webhook.ts` (new organized structure)
- ✅ Added `SNAPSHOTS_DIR` environment variable
- ✅ All environment variables properly configured

### 2. `opencode-bridge.service`
- ✅ Updated to use `src/webhook.ts` (new organized structure)
- ✅ Added all required environment variables
- ✅ Consistent with cursur-webhook.service

### 3. `gh-webhook-forward.service`
- ✅ No changes needed (just forwards webhooks)

## Environment Variables / متغيرات البيئة

All services now include:

```ini
Environment=PORT=8081
Environment=WORKSPACE_PATH=/home/github/numrh-platform
Environment=SNAPSHOTS_DIR=/home/github/opencode-github-bridge/workspace-snapshots
Environment=SESSIONS_FILE=/home/github/opencode-github-bridge/sessions.json
Environment=AGENT_CMD=/home/github/.local/bin/agent
Environment="PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/home/github/.local/bin"
```

## How to Update Services / كيفية تحديث الخدمات

### Step 1: Copy Updated Service Files
```bash
sudo cp services/cursur-webhook.service /etc/systemd/system/
sudo cp services/opencode-bridge.service /etc/systemd/system/
```

### Step 2: Reload Systemd
```bash
sudo systemctl daemon-reload
```

### Step 3: Restart Services
```bash
sudo systemctl restart cursur-webhook
sudo systemctl restart opencode-bridge  # if using this service
```

### Step 4: Check Status
```bash
sudo systemctl status cursur-webhook
```

## Verification / التحقق

After updating, verify:

1. **Service is running**:
   ```bash
   sudo systemctl status cursur-webhook
   ```

2. **Health endpoint works**:
   ```bash
   curl http://localhost:8081/health
   ```

3. **Logs show correct startup**:
   ```bash
   tail -f /home/github/opencode-github-bridge/webhook.log
   ```

## Expected Log Output / المخرجات المتوقعة

You should see:
```
🚀 Agent Bridge Active
📂 Original Workspace: /home/github/numrh-platform
📸 Snapshots Directory: /home/github/opencode-github-bridge/workspace-snapshots
💾 Sessions file: /home/github/opencode-github-bridge/sessions.json
📡 Listening on http://localhost:8081/github/event
✅ Workspace snapshots will be created to protect original repo
```

## Troubleshooting / استكشاف الأخطاء

### Service Fails to Start

1. **Check service file path**:
   ```bash
   cat /etc/systemd/system/cursur-webhook.service | grep ExecStart
   ```
   Should show: `npm exec tsx src/webhook.ts`

2. **Check logs**:
   ```bash
   journalctl -u cursur-webhook -n 50
   ```

3. **Verify file exists**:
   ```bash
   ls -la /home/github/opencode-github-bridge/src/webhook.ts
   ```

### Permission Errors

If you see permission errors:
```bash
sudo chown -R github:github /home/github/opencode-github-bridge
sudo chmod +x /home/github/opencode-github-bridge/src/webhook.ts
```

## Notes / ملاحظات

- Service files are in `services/` directory
- Copy to `/etc/systemd/system/` to activate
- Always run `systemctl daemon-reload` after updating service files
- Check logs if service fails to start
