#!/bin/bash
# Script to scale Temporal workers

NUM_WORKERS=${1:-1}

echo "🔧 Scaling Temporal workers to $NUM_WORKERS instances..."

# Scale the workers
docker compose up -d --scale temporal-worker=$NUM_WORKERS

# Wait a moment for containers to start
sleep 2

# Show status
echo ""
echo "📊 Worker Status:"
docker compose ps temporal-worker

echo ""
echo "📋 To view logs:"
echo "   docker compose logs -f temporal-worker"
echo ""
echo "📋 To view logs for a specific worker:"
echo "   docker compose logs -f temporal-worker-1"
