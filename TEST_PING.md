# Test Ping Event / اختبار حدث Ping

## Basic Ping Test / اختبار Ping الأساسي

```bash
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{"zen":"test"}'
```

**Expected Response:** `pong`

## With Verbose Output / مع مخرجات تفصيلية

```bash
curl -v -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{"zen":"test"}'
```

## Test with Lowercase Header / اختبار مع رأس صغير

```bash
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "x-github-event: ping" \
  -d '{"zen":"test"}'
```

## Test with Full GitHub Ping Payload / اختبار مع payload كامل من GitHub

```bash
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{
    "zen": "Design for failure.",
    "hook_id": 123456,
    "hook": {
      "type": "Repository",
      "id": 123456,
      "name": "web",
      "active": true,
      "events": ["issues", "issue_comment"],
      "config": {
        "url": "http://localhost:8081/github/event",
        "content_type": "json"
      }
    },
    "repository": {
      "full_name": "test/repo"
    }
  }'
```

## One-Line Command / أمر سطر واحد

```bash
curl -X POST http://localhost:8081/github/event -H "Content-Type: application/json" -H "X-GitHub-Event: ping" -d '{"zen":"test"}'
```

## Test from Remote Server / اختبار من خادم بعيد

Replace `localhost` with your server IP:

```bash
curl -X POST http://YOUR_SERVER_IP:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{"zen":"test"}'
```

## Check Response Status / التحقق من حالة الاستجابة

```bash
curl -w "\nHTTP Status: %{http_code}\n" -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{"zen":"test"}'
```

**Expected:** HTTP Status: 200

## Test and Save Response / اختبار وحفظ الاستجابة

```bash
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{"zen":"test"}' \
  -o ping_response.txt

cat ping_response.txt
```

## Quick Test Script / سكريبت اختبار سريع

```bash
#!/bin/bash
echo "Testing ping event..."
RESPONSE=$(curl -s -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: ping" \
  -d '{"zen":"test"}')

if [ "$RESPONSE" = "pong" ]; then
  echo "✅ Ping test passed!"
else
  echo "❌ Ping test failed. Response: $RESPONSE"
fi
```
