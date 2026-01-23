/**
 * GitHub Webhook Signature Verification
 * Verifies that webhook requests are authentic using HMAC SHA-256
 */

import crypto from 'crypto';

/**
 * Verify GitHub webhook signature
 * 
 * @param payload - Raw request body (string or Buffer)
 * @param signature - X-Hub-Signature-256 header value
 * @param secret - GitHub webhook secret
 * @returns true if signature is valid, false otherwise
 */
export function verifyGitHubWebhook(
  payload: string | Buffer,
  signature: string | string[] | undefined,
  secret: string | undefined
): boolean {
  // If no secret is configured, skip verification (for development)
  if (!secret) {
    console.warn('⚠️  GITHUB_WEBHOOK_SECRET not set - webhook verification disabled');
    return true; // Allow in development, but warn
  }

  // If no signature provided, reject
  if (!signature) {
    console.error('❌ Missing X-Hub-Signature-256 header');
    return false;
  }

  // Handle array of signatures (shouldn't happen, but be safe)
  const sig = Array.isArray(signature) ? signature[0] : signature;

  // GitHub sends signature as "sha256=<hex>"
  if (!sig.startsWith('sha256=')) {
    console.error('❌ Invalid signature format - expected sha256= prefix');
    return false;
  }

  // Extract the hex signature
  const receivedSignature = sig.substring(7);

  // Calculate expected signature
  const payloadBuffer = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payloadBuffer)
    .digest('hex');

  // Use constant-time comparison to prevent timing attacks
  const isValid = crypto.timingSafeEqual(
    Buffer.from(receivedSignature, 'hex'),
    Buffer.from(expectedSignature, 'hex')
  );

  if (!isValid) {
    console.error('❌ Webhook signature verification failed');
    console.error(`   Expected: ${expectedSignature.substring(0, 16)}...`);
    console.error(`   Received: ${receivedSignature.substring(0, 16)}...`);
  } else {
    console.log('✅ Webhook signature verified');
  }

  return isValid;
}

/**
 * Express middleware to verify GitHub webhook signatures
 * 
 * @param secret - GitHub webhook secret (from config)
 * @returns Express middleware function
 */
export function githubWebhookVerification(secret: string | undefined) {
  return (req: any, res: any, next: any) => {
    // Get the signature from headers
    const signature = req.headers['x-hub-signature-256'] || req.headers['X-Hub-Signature-256'];

    // Get raw body (must be raw, not parsed JSON)
    // Note: This requires express.raw() middleware for JSON payloads
    const payload = req.body;

    // Verify signature
    const isValid = verifyGitHubWebhook(payload, signature, secret);

    if (!isValid) {
      console.error('❌ Webhook signature verification failed - rejecting request');
      return res.status(401).json({
        error: 'Invalid webhook signature',
        message: 'Request signature does not match expected signature',
      });
    }

    // Signature is valid, continue to next middleware
    next();
  };
}
