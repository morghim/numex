# How to Get Running Command / كيفية الحصول على الأمر قيد التشغيل

## Quick Commands / أوامر سريعة

### Method 1: Simple ps command / الطريقة 1: أمر ps بسيط
```bash
ps aux | grep webhook | grep -v grep
```

### Method 2: Get full command line / الطريقة 2: الحصول على سطر الأمر الكامل
```bash
ps -fp $(pgrep -f "tsx.*webhook" | head -1)
```

### Method 3: Read from /proc / الطريقة 3: القراءة من /proc
```bash
cat /proc/$(pgrep -f "tsx.*webhook" | head -1)/cmdline | tr '\0' ' '
```

### Method 4: Use the script / الطريقة 4: استخدام السكريبت
```bash
./get-running-command.sh
```

### Method 5: Check systemd service / الطريقة 5: فحص خدمة systemd
```bash
systemctl status opencode-bridge
# or
systemctl show opencode-bridge --property=ExecStart
```

## Current Running Command / الأمر قيد التشغيل حالياً

Based on the check, the service is running with:

```bash
npm exec tsx src/webhook.ts
```

**Full systemd command:**
```bash
/bin/bash -c 'source /home/github/.nvm/nvm.sh && cd /home/github/opencode-github-bridge && npm exec tsx src/webhook.ts'
```

**Environment variables:**
- `PORT=8081`
- `WORKSPACE_PATH=/home/github/numrh-platform`

## To Run Manually / للتشغيل يدوياً

```bash
cd /home/github/opencode-github-bridge
npm exec tsx src/webhook.ts
```

Or using npm script:
```bash
cd /home/github/opencode-github-bridge
npm run webhook
```

## All Methods Summary / ملخص جميع الطرق

| Method | Command |
|--------|---------|
| **Simple check** | `ps aux \| grep webhook` |
| **Full command** | `ps -fp $(pgrep -f "tsx.*webhook")` |
| **From /proc** | `cat /proc/$(pgrep -f "tsx.*webhook")/cmdline \| tr '\0' ' '` |
| **Script** | `./get-running-command.sh` |
| **Systemd** | `systemctl status opencode-bridge` |
