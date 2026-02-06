#!/bin/bash
# Build Frontend UI Script
# Builds the React frontend for production

set -e

echo "🏗️  Building frontend UI..."

cd "$(dirname "$0")/../frontend"

if [ ! -f "package.json" ]; then
  echo "❌ Frontend directory not found or package.json missing"
  exit 1
fi

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
  echo "📦 Installing frontend dependencies..."
  npm install
fi

# Build the frontend
echo "🔨 Building frontend..."
npm run build

echo "✅ Frontend built successfully!"
echo "   Output: frontend/dist/"
echo "   The UI will be served from the webhook server at http://localhost:8081/"
