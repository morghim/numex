# Service Update Instructions / تعليمات تحديث الخدمة

## ⚠️ Important: Service Update Required / مهم: تحديث الخدمة مطلوب

The service files have been updated to use the new organized code structure. You need to update the systemd service files.

تم تحديث ملفات الخدمة لاستخدام البنية الجديدة المنظمة. تحتاج إلى تحديث ملفات systemd.

## Quick Update / التحديث السريع

Run this command:

```bash
sudo /home/github/opencode-github-bridge/scripts/update-service.sh
```

Or manually:

```bash
# 1. Copy updated service file
sudo cp /home/github/opencode-github-bridge/services/cursur-webhook.service /etc/systemd/system/

# 2. Reload systemd
sudo systemctl daemon-reload

# 3. Restart service
sudo systemctl restart cursur-webhook

# 4. Check status
sudo systemctl status cursur-webhook
```

## What Changed / ما الذي تغير

### Before / قبل:
- Service tried to run: `cursur-webhook.ts` (deleted file)
- Missing `SNAPSHOTS_DIR` environment variable

### After / بعد:
- Service runs: `src/webhook.ts` (new organized structure)
- Includes `SNAPSHOTS_DIR` environment variable
- All environment variables properly configured

## Service File Location / موقع ملف الخدمة

- **Source**: `/home/github/opencode-github-bridge/services/cursur-webhook.service`
- **Systemd**: `/etc/systemd/system/cursur-webhook.service`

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

## Expected Output / المخرجات المتوقعة

You should see in logs:
```
🚀 Agent Bridge Active
📂 Original Workspace: /home/github/numrh-platform
📸 Snapshots Directory: /home/github/opencode-github-bridge/workspace-snapshots
💾 Sessions file: /home/github/opencode-github-bridge/sessions.json
📡 Listening on http://localhost:8081/github/event
✅ Workspace snapshots will be created to protect original repo
```

## Troubleshooting / استكشاف الأخطاء

### Service Still Fails

1. **Check if file exists**:
   ```bash
   ls -la /home/github/opencode-github-bridge/src/webhook.ts
   ```

2. **Check service file**:
   ```bash
   cat /etc/systemd/system/cursur-webhook.service | grep ExecStart
   ```
   Should show: `npm exec tsx src/webhook.ts`

3. **View detailed logs**:
   ```bash
   journalctl -u cursur-webhook -n 50 --no-pager
   ```

### Permission Errors

```bash
sudo chown -R github:github /home/github/opencode-github-bridge
```

## Summary / الملخص

✅ Service files updated in `services/` directory
✅ Script created: `scripts/update-service.sh`
⚠️ **Action required**: Run update script or manually copy service files
✅ After update: Service will use new organized code structure
