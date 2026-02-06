#!/bin/bash

# Temporal Docker Setup Script
# This script sets up Temporal using Docker Compose

set -e

echo "🚀 OpenCode GitHub Bridge - Temporal Setup"
echo "=========================================="
echo ""

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# Check if .env.temporal exists
if [ ! -f ".env.temporal" ]; then
    echo "⚠️  .env.temporal not found. Creating from template..."
    cp .env.temporal.example .env.temporal 2>/dev/null || echo "Please create .env.temporal manually"
fi

# Start Temporal with Docker Compose
echo "📦 Starting Temporal with Docker Compose..."
if command -v docker-compose &> /dev/null; then
    docker-compose up -d
else
    docker compose up -d
fi

# Wait for Temporal to be ready
echo "⏳ Waiting for Temporal to be ready..."
sleep 15

# Check if Temporal is running
if docker ps | grep -q temporal; then
    echo "✅ Temporal is running"
    echo ""
    echo "📊 Services:"
    echo "   - Temporal gRPC: localhost:7233"
    echo "   - Temporal UI: http://localhost:8080"
    echo "   - PostgreSQL: localhost:5432"
    echo ""
    echo "🔍 Check status:"
    echo "   docker ps"
    echo ""
    echo "📋 View logs:"
    echo "   docker-compose logs -f temporal"
    echo ""
    echo "🛑 Stop services:"
    echo "   docker-compose down"
    echo ""
else
    echo "❌ Temporal failed to start"
    echo "📋 Check logs:"
    echo "   docker-compose logs temporal"
    exit 1
fi

# Test connection
echo "🧪 Testing Temporal connection..."
if command -v tctl &> /dev/null; then
    tctl --address localhost:7233 cluster health || echo "⚠️  tctl not configured, but Temporal is running"
else
    echo "ℹ️  Install tctl for CLI access: https://docs.temporal.io/cli"
fi

echo ""
echo "✅ Setup complete!"
