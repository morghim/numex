# Test Ping with Full GitHub Payload / اختبار Ping مع Payload كامل من GitHub

## Quick Test / اختبار سريع

### Using Script / استخدام السكريبت:
```bash
./test-ping-full.sh
```

### Using JSON File / استخدام ملف JSON:
```bash
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -H "X-GitHub-Delivery: abd08aec-f01a-11f0-8db4-b1e7cee1c82b" \
  -H "X-GitHub-Hook-ID: 591285972" \
  -H "User-Agent: GitHub-Hookshot/096674c" \
  -d @test-ping-payload.json
```

## Full Command / الأمر الكامل

```bash
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -H "X-GitHub-Delivery: abd08aec-f01a-11f0-8db4-b1e7cee1c82b" \
  -H "X-GitHub-Hook-ID: 591285972" \
  -H "User-Agent: GitHub-Hookshot/096674c" \
  -d '{
  "zen": "Keep it logically awesome.",
  "hook_id": 591285972,
  "hook": {
    "type": "Repository",
    "id": 591285972,
    "name": "cli",
    "active": false,
    "events": ["issues", "issue_comment"],
    "config": {
      "content_type": "json",
      "insecure_ssl": "0",
      "url": "https://webhook-forwarder.github.com/hook"
    }
  },
  "repository": {
    "id": 1110244895,
    "name": "numrh-platform",
    "full_name": "morghim/numrh-platform",
    "private": true
  },
  "sender": {
    "login": "morghim",
    "id": 73578021,
    "type": "User"
  }
}'
```

## Expected Response / الاستجابة المتوقعة

**Response:** `pong`  
**HTTP Status:** `200 OK`

## What the Server Logs / ما يسجله الخادم

```
📥 Received webhook event: ping
✅ GitHub connection verified.
📦 Delivery ID: abd08aec-f01a-11f0-8db4-b1e7cee1c82b
🔗 Hook ID: 591285972
```

## Files Created / الملفات المنشأة

1. **`test-ping-full.sh`** - Script with full payload
2. **`test-ping-payload.json`** - Simplified JSON payload file
3. **`TEST_PING_FULL.md`** - This guide

## Notes / ملاحظات

- The ping event **does not require** `repository` or `issue` data
- The server handles ping **before** checking for repository/issue
- All GitHub headers are logged for debugging
