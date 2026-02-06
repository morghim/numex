# Webhook Forwarder Information / معلومات Webhook Forwarder

## How It Works / كيف يعمل

GitHub sends webhooks to: `https://webhook-forwarder.github.com/hook`

This is the **GitHub Webhook Forwarder** service that forwards events to your local server.

## Flow / التدفق

```
GitHub → webhook-forwarder.github.com → Your Server (localhost:8081/github/event)
```

## Headers from GitHub / رؤوس من GitHub

When GitHub sends a ping event, it includes:

- `X-GitHub-Event: ping`
- `X-GitHub-Delivery: <unique-id>`
- `X-GitHub-Hook-ID: <hook-id>`
- `User-Agent: GitHub-Hookshot/<version>`
- `Content-Type: application/json`

## Test with All Headers / اختبار مع جميع الرؤوس

```bash
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -H "X-GitHub-Delivery: abd08aec-f01a-11f0-8db4-b1e7cee1c82b" \
  -H "X-GitHub-Hook-ID: 591285569" \
  -H "User-Agent: GitHub-Hookshot/096674c" \
  -d '{"zen":"test"}'
```

## Webhook Forwarder Service / خدمة Webhook Forwarder

The forwarder service (`gh-webhook-forward.service`) runs:

```bash
gh webhook forward \
  --repo="morghim/numrh-platform" \
  --events="issues,issue_comment" \
  --url="http://localhost:8081/github/event"
```

This service:
1. Listens to GitHub webhooks
2. Forwards them to your local server
3. Handles authentication automatically

## Check Forwarder Status / التحقق من حالة Forwarder

```bash
# Check if forwarder is running
systemctl status gh-webhook-forward

# Check process
ps aux | grep "gh webhook forward"
```

## Ping Event Handling / معالجة حدث Ping

The server now logs additional information when ping is received:

```
✅ GitHub connection verified.
📦 Delivery ID: abd08aec-f01a-11f0-8db4-b1e7cee1c82b
🔗 Hook ID: 591285569
```

## Troubleshooting / استكشاف الأخطاء

### Issue: Ping returns 404

**Check:**
1. Is webhook forwarder running?
   ```bash
   systemctl status gh-webhook-forward
   ```

2. Is webhook server running?
   ```bash
   curl http://localhost:8081/health
   ```

3. Check logs:
   ```bash
   tail -f webhook.log
   ```

### Issue: Forwarder not receiving events

**Check:**
1. GitHub webhook configuration
2. Forwarder service status
3. Network connectivity

## Summary / الملخص

- ✅ GitHub sends to `webhook-forwarder.github.com`
- ✅ Forwarder forwards to `localhost:8081/github/event`
- ✅ Server handles ping and returns `pong`
- ✅ All headers are logged for debugging
