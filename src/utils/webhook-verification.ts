/**
 * GitHub Webhook Signature Verification
 * Verifies that webhook requests are authentic using HMAC SHA-256
 */

import type { Request, Response } from 'express';
import { logger } from './logger.js';
import * as crypto from 'crypto';

export type WebhookRequest = Request & { rawBody?: Buffer };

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
  // Only allow unsigned webhooks in explicit insecure mode or tests.
  if (!secret) {
    if (process.env.NODE_ENV === 'test' || process.env.ALLOW_INSECURE_WEBHOOKS === 'true') {
      logger.warn('⚠️  GITHUB_WEBHOOK_SECRET not set - webhook verification relaxed for this environment');
      return true;
    }
    logger.error('❌ GITHUB_WEBHOOK_SECRET not set - refusing unsigned webhook');
    return false;
  }

  // If no signature provided, reject
  if (!signature) {
    logger.error('❌ Missing X-Hub-Signature-256 header');
    return false;
  }

  // Handle array of signatures (shouldn't happen, but be safe)
  const sig = Array.isArray(signature) ? signature[0] : signature;

  // GitHub sends signature as "sha256=<hex>"
  if (!sig.startsWith('sha256=')) {
    logger.error('❌ Invalid signature format - expected sha256= prefix');
    return false;
  }

  // Extract the hex signature
  const receivedSignature = sig.substring(7);
  if (!/^[a-fA-F0-9]{64}$/.test(receivedSignature)) {
    logger.error('❌ Invalid signature value - expected 64 hex characters');
    return false;
  }

  // Calculate expected signature
  const payloadBuffer = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payloadBuffer)
    .digest('hex');

  // Use constant-time comparison to prevent timing attacks
  const receivedBuffer = Buffer.from(receivedSignature, 'hex');
  const expectedBuffer = Buffer.from(expectedSignature, 'hex');
  if (receivedBuffer.length !== expectedBuffer.length) {
    logger.error('❌ Webhook signature length mismatch');
    return false;
  }

  const isValid = crypto.timingSafeEqual(receivedBuffer, expectedBuffer);

  if (!isValid) {
    logger.error('❌ Webhook signature verification failed');
    logger.error(`   Expected: ${expectedSignature.substring(0, 16)}...`);
    logger.error(`   Received: ${receivedSignature.substring(0, 16)}...`);
  } else {
    logger.info('✅ Webhook signature verified');
  }

  return isValid;
}

const INVALID_SIGNATURE_MESSAGE =
  'Request signature does not match expected signature. Please verify GITHUB_WEBHOOK_SECRET is set correctly.';

/**
 * Shared verify + parse: ensure body is Buffer, verify signature with given secret, parse JSON into req.body.
 * Call from route handlers after raw body is available. Returns true if valid and req.body is set; false if response was sent.
 */
export function verifyAndParseWebhookBody(
  req: WebhookRequest,
  res: Response,
  secret: string | undefined
): boolean {
  const signature = req.headers['x-hub-signature-256'] || req.headers['X-Hub-Signature-256'];
  const rawBody = req.body;

  if (!rawBody || !Buffer.isBuffer(rawBody)) {
    logger.error('❌ Webhook body is not a Buffer - middleware configuration error');
    res.status(500).json({
      error: 'Server configuration error',
      message: 'Webhook body parsing failed',
    });
    return false;
  }

  if (!verifyGitHubWebhook(rawBody, signature, secret)) {
    logger.error('❌ Webhook signature verification failed - rejecting request');
    res.status(401).json({
      error: 'Invalid webhook signature',
      message: INVALID_SIGNATURE_MESSAGE,
    });
    return false;
  }

  req.rawBody = rawBody;
  try {
    req.body = JSON.parse(rawBody.toString('utf8'));
  } catch (parseError: unknown) {
    logger.error('❌ Failed to parse webhook body as JSON:', parseError);
    res.status(400).json({
      error: 'Invalid JSON payload',
      message: 'Request body is not valid JSON',
    });
    return false;
  }
  return true;
}

/**
 * Express middleware to verify GitHub webhook signatures
 * 
 * @param secret - GitHub webhook secret (from config)
 * @returns Express middleware function
 */
export function githubWebhookVerification(secret: string | undefined) {
  return (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    // Get the signature from headers
    const signature = req.headers['x-hub-signature-256'] || req.headers['X-Hub-Signature-256'];

    // Get raw body (must be raw, not parsed JSON)
    // Note: This requires express.raw() middleware for JSON payloads
    const payload = req.body;

    // Verify signature
    const isValid = verifyGitHubWebhook(payload, signature, secret);

    if (!isValid) {
      logger.error('❌ Webhook signature verification failed - rejecting request');
      return res.status(401).json({
        error: 'Invalid webhook signature',
        message: 'Request signature does not match expected signature',
      });
    }

    // Signature is valid, continue to next middleware
    next();
  };
}
