# GitHub Webhook Authentication / مصادقة Webhook من GitHub

## Overview / نظرة عامة

This document explains how to configure and use GitHub webhook secret authentication to secure webhook endpoints.

## Configuration / التكوين

### 1. Set Webhook Secret in Environment

Add the `GITHUB_WEBHOOK_SECRET` to your `.env` file:

```bash
GITHUB_WEBHOOK_SECRET=your_webhook_secret_here
```

### 2. Generate a Strong Secret

Generate a secure random secret using one of these methods:

**Using OpenSSL:**
```bash
openssl rand -hex 32
```

**Using Node.js:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Using Python:**
```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

### 3. Configure GitHub Webhook

1. Go to your GitHub repository
2. Navigate to **Settings** → **Webhooks**
3. Click **Add webhook** or edit existing webhook
4. Set the **Payload URL** to your webhook endpoint (e.g., `https://your-domain.com/github/event`)
5. Set **Content type** to `application/json`
6. In the **Secret** field, paste the same secret you set in `.env`
7. Select which events to send (or select "Send me everything")
8. Click **Add webhook** or **Update webhook**

## How It Works / كيف يعمل

### Signature Verification Process

1. **GitHub sends webhook** with:
   - `X-Hub-Signature-256` header containing HMAC SHA-256 signature
   - Raw JSON payload in request body

2. **Server verifies signature**:
   - Calculates expected signature using `GITHUB_WEBHOOK_SECRET`
   - Compares with received signature using constant-time comparison
   - Rejects request if signatures don't match

3. **If valid**, request is processed normally

### Security Features

- ✅ **HMAC SHA-256** signature algorithm
- ✅ **Constant-time comparison** to prevent timing attacks
- ✅ **401 Unauthorized** response for invalid signatures
- ✅ **Detailed logging** for debugging

## Development Mode / وضع التطوير

If `GITHUB_WEBHOOK_SECRET` is not set, the server will:
- ⚠️ Log a warning
- ✅ Allow requests (for development/testing)
- ⚠️ **Not recommended for production**

**For production, always set `GITHUB_WEBHOOK_SECRET`.**

## Testing / الاختبار

### Test with GitHub CLI

```bash
# Generate test payload
gh api repos/:owner/:repo/hooks/:hook_id/test --method POST
```

### Test with curl

```bash
# Create test payload
PAYLOAD='{"action":"opened","issue":{"number":1,"title":"Test"}}'

# Calculate signature
SECRET="your_webhook_secret"
SIGNATURE=$(echo -n "$PAYLOAD" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')

# Send request
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-Hub-Signature-256: sha256=$SIGNATURE" \
  -H "X-GitHub-Event: issues" \
  -d "$PAYLOAD"
```

### Test with Invalid Signature

```bash
# Send request with wrong signature
curl -X POST http://localhost:8081/github/event \
  -H "Content-Type: application/json" \
  -H "X-Hub-Signature-256: sha256=invalid_signature" \
  -H "X-GitHub-Event: issues" \
  -d '{"action":"opened"}'

# Expected response: 401 Unauthorized
```

## Troubleshooting / استكشاف الأخطاء

### Issue: "Missing X-Hub-Signature-256 header"

**Cause:** Request doesn't include signature header

**Solution:**
- Ensure GitHub webhook is configured with a secret
- Check that webhook is sending from GitHub (not manual test)

### Issue: "Webhook signature verification failed"

**Cause:** Secret mismatch

**Solution:**
1. Verify `GITHUB_WEBHOOK_SECRET` in `.env` matches GitHub webhook secret
2. Check for extra spaces or newlines in secret
3. Regenerate secret and update both `.env` and GitHub webhook settings

### Issue: "Invalid signature format"

**Cause:** Signature header format is incorrect

**Solution:**
- Ensure GitHub is sending `X-Hub-Signature-256` header
- Check that signature starts with `sha256=`

## Implementation Details / تفاصيل التنفيذ

### Files Modified

1. **`src/config/index.ts`**
   - Added `githubWebhookSecret` configuration

2. **`src/utils/webhook-verification.ts`** (new)
   - `verifyGitHubWebhook()` - Verifies webhook signature
   - Uses Node.js `crypto` module for HMAC SHA-256

3. **`src/webhook-server.ts`**
   - Added raw body parser for webhook endpoint
   - Added signature verification before processing
   - Returns 401 for invalid signatures

### Code Flow

```
1. Request arrives at /github/event
2. express.raw() middleware captures raw body
3. verifyGitHubWebhook() checks signature
4. If valid: Parse JSON and process request
5. If invalid: Return 401 Unauthorized
```

## Best Practices / أفضل الممارسات

1. ✅ **Always use HTTPS** in production
2. ✅ **Use strong secrets** (32+ bytes, random)
3. ✅ **Rotate secrets** periodically
4. ✅ **Monitor logs** for failed verifications
5. ✅ **Never commit secrets** to version control
6. ✅ **Use environment variables** for secrets

## Security Considerations / اعتبارات الأمن

- 🔒 **Secret Storage**: Store secrets in environment variables, not code
- 🔒 **Secret Rotation**: Rotate secrets periodically
- 🔒 **HTTPS Only**: Always use HTTPS for webhook endpoints
- 🔒 **Rate Limiting**: Consider adding rate limiting for webhook endpoints
- 🔒 **IP Whitelisting**: Optionally whitelist GitHub IP ranges

## GitHub IP Ranges / نطاقات IP لـ GitHub

GitHub publishes their webhook IP ranges. You can optionally whitelist these:

- **Meta API**: `https://api.github.com/meta`
- **IP Ranges**: Check GitHub's documentation for current ranges

Note: Signature verification is more secure than IP whitelisting alone.

## References / المراجع

- [GitHub Webhook Security](https://docs.github.com/en/webhooks/using-webhooks/securing-your-webhooks)
- [HMAC SHA-256](https://en.wikipedia.org/wiki/HMAC)
- [Node.js Crypto Module](https://nodejs.org/api/crypto.html)
