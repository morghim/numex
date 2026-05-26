#!/usr/bin/env bash
# Webhook regression suite: run all webhook-related tests (unit + integration + verification).
# Use: ./tests/run_webhook_regression.sh   or   npm run test:webhook
set -e
cd "$(dirname "$0")/.."
npm run test:webhook
