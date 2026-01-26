#!/bin/bash
# Start Production Server Script
# Script to start the OpenCode Bridge server in production mode

set -e

echo "🚀 Starting OpenCode Bridge in Production Mode..."
echo ""

# Check if frontend is built
if [ ! -d "frontend/dist" ]; then
  echo "⚠️  Frontend not built. Building now..."
  npm run build:ui
fi

# Set production environment
export NODE_ENV=production
export PORT=${PORT:-8081}

# Start server
echo "✅ Starting server on port $PORT..."
echo "   UI: http://localhost:$PORT/"
echo "   API: http://localhost:$PORT/api"
echo "   Webhook: http://localhost:$PORT/github/event"
echo "   Health: http://localhost:$PORT/health"
echo ""

# Run server
tsx src/webhook.ts
