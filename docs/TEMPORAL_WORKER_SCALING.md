# Temporal Worker Scaling Guide
# دليل توسيع عمال Temporal

## Overview / نظرة عامة

This guide explains how to scale Temporal workers in production using systemd services.

## Architecture / البنية المعمارية

### Worker Scaling Strategy

```
Temporal Server
    ↓
Task Queue (default)
    ↓
┌─────────┬─────────┬─────────┬─────────┐
│Worker 1 │Worker 2 │Worker 3 │Worker N │
└─────────┴─────────┴─────────┴─────────┘
```

Each worker instance:
- Connects to the same Temporal server
- Listens to the same task queue
- Processes workflows and activities independently
- Can be scaled horizontally

## Setup / الإعداد

### 1. Install Systemd Service Files

```bash
# Copy service files to systemd directory
sudo cp services/temporal-worker@.service /etc/systemd/system/
sudo systemctl daemon-reload
```

### 2. Enable and Start Workers

```bash
# Start 3 workers (default)
sudo systemctl start temporal-worker@1.service
sudo systemctl start temporal-worker@2.service
sudo systemctl start temporal-worker@3.service

# Enable auto-start on boot
sudo systemctl enable temporal-worker@1.service
sudo systemctl enable temporal-worker@2.service
sudo systemctl enable temporal-worker@3.service
```

### 3. Using the Scale Script

```bash
# Make script executable
chmod +x scripts/scale-workers.sh

# Start 3 workers
./scripts/scale-workers.sh start 3

# Scale to 5 workers
./scripts/scale-workers.sh scale 5

# Check status
./scripts/scale-workers.sh status

# Stop all workers
./scripts/scale-workers.sh stop
```

## Scaling Operations / عمليات التوسيع

### Manual Scaling

**Start Workers:**
```bash
# Start individual worker
sudo systemctl start temporal-worker@1.service

# Start multiple workers
sudo systemctl start temporal-worker@{1..5}.service
```

**Stop Workers:**
```bash
# Stop individual worker
sudo systemctl stop temporal-worker@1.service

# Stop multiple workers
sudo systemctl stop temporal-worker@{1..5}.service
```

**Check Status:**
```bash
# Check specific worker
sudo systemctl status temporal-worker@1.service

# Check all workers
sudo systemctl list-units temporal-worker@*.service
```

### Using Scale Script

**Start Workers:**
```bash
# Start default (3 workers)
./scripts/scale-workers.sh start

# Start specific count
./scripts/scale-workers.sh start 5
```

**Scale Workers:**
```bash
# Scale to 5 workers (adds or removes as needed)
./scripts/scale-workers.sh scale 5

# Scale to 1 worker
./scripts/scale-workers.sh scale 1
```

**Status:**
```bash
# Show worker status
./scripts/scale-workers.sh status
```

**Restart:**
```bash
# Restart all active workers
./scripts/scale-workers.sh restart

# Restart specific count
./scripts/scale-workers.sh restart 3
```

## Configuration / التكوين

### Worker Instance Configuration

Each worker instance can be configured via environment variables:

**Service File:** `/etc/systemd/system/temporal-worker@.service`

```ini
# Worker instance ID (automatically set)
Environment=WORKER_INSTANCE=%i

# Task queue (can be different per instance)
Environment=WORKER_TASK_QUEUE=default

# Resource limits
MemoryMax=2G
CPUQuota=200%
```

### Different Task Queues

You can run workers on different task queues:

```bash
# Worker 1: default queue
sudo systemctl start temporal-worker@1.service

# Worker 2: high-priority queue (requires service modification)
# Edit service file to set WORKER_TASK_QUEUE=high-priority
sudo systemctl start temporal-worker@2.service
```

### Resource Limits

Adjust resource limits in the service file:

```ini
# Memory limit
MemoryMax=2G

# CPU limit (200% = 2 cores)
CPUQuota=200%

# File descriptors
LimitNOFILE=65536
```

## Monitoring / المراقبة

### View Logs

**Single Worker:**
```bash
# View logs
sudo journalctl -u temporal-worker@1.service -f

# Last 100 lines
sudo journalctl -u temporal-worker@1.service -n 100
```

**All Workers:**
```bash
# View all worker logs
sudo journalctl -u 'temporal-worker@*' -f

# Filter by priority
sudo journalctl -u 'temporal-worker@*' -p err
```

### Status Check

```bash
# Quick status
./scripts/scale-workers.sh status

# Detailed status
sudo systemctl status temporal-worker@1.service
```

### Metrics

Monitor worker performance:

```bash
# CPU and memory usage
top -p $(pgrep -f "temporal.*worker")

# Process count
ps aux | grep "temporal.*worker" | wc -l
```

## Auto-Scaling / التوسيع التلقائي

### Based on Queue Size

Create an auto-scaling script:

```bash
#!/bin/bash
# auto-scale-workers.sh

TARGET_QUEUE_SIZE=10  # Scale up if queue > 10
MIN_WORKERS=2
MAX_WORKERS=10

# Get current queue size (example - adjust based on your metrics)
QUEUE_SIZE=$(temporal workflow list --query "state='RUNNING'" | wc -l)

# Get current worker count
CURRENT_WORKERS=$(./scripts/scale-workers.sh status | grep "Active:" | awk '{print $2}')

if [ "$QUEUE_SIZE" -gt "$TARGET_QUEUE_SIZE" ] && [ "$CURRENT_WORKERS" -lt "$MAX_WORKERS" ]; then
  # Scale up
  NEW_COUNT=$((CURRENT_WORKERS + 1))
  ./scripts/scale-workers.sh scale $NEW_COUNT
elif [ "$QUEUE_SIZE" -lt "$TARGET_QUEUE_SIZE" ] && [ "$CURRENT_WORKERS" -gt "$MIN_WORKERS" ]; then
  # Scale down
  NEW_COUNT=$((CURRENT_WORKERS - 1))
  ./scripts/scale-workers.sh scale $NEW_COUNT
fi
```

### Cron Job for Auto-Scaling

```bash
# Add to crontab (runs every 5 minutes)
*/5 * * * * /home/github/opencode-github-bridge/scripts/auto-scale-workers.sh
```

## Best Practices / أفضل الممارسات

### 1. Start with Few Workers

- Begin with 2-3 workers
- Monitor performance
- Scale up based on load

### 2. Resource Allocation

- Each worker: 1-2GB RAM, 1-2 CPU cores
- Total workers should not exceed server capacity
- Leave resources for Temporal server and webhook server

### 3. Task Queue Distribution

- Use multiple task queues for different priorities
- High-priority tasks: dedicated workers
- Low-priority tasks: shared workers

### 4. Monitoring

- Monitor worker logs regularly
- Set up alerts for worker failures
- Track queue depth and processing time

### 5. Graceful Shutdown

- Workers handle SIGTERM gracefully
- Allow 30 seconds for shutdown
- Use `systemctl stop` (not kill)

## Troubleshooting / حل المشاكل

### Worker Not Starting

**Check logs:**
```bash
sudo journalctl -u temporal-worker@1.service -n 50
```

**Common issues:**
- Temporal server not running
- Database connection issues
- Port conflicts
- Permission issues

### Worker Crashing

**Check for:**
- Memory leaks
- Unhandled exceptions
- Resource exhaustion
- Temporal server connectivity

**Solution:**
```bash
# Restart worker
sudo systemctl restart temporal-worker@1.service

# Check logs
sudo journalctl -u temporal-worker@1.service -f
```

### Too Many Workers

**Symptoms:**
- High CPU usage
- Memory pressure
- Slow performance

**Solution:**
```bash
# Scale down
./scripts/scale-workers.sh scale 3
```

### Too Few Workers

**Symptoms:**
- Long queue times
- Slow workflow execution
- Backlog of tasks

**Solution:**
```bash
# Scale up
./scripts/scale-workers.sh scale 5
```

## Production Deployment / النشر للإنتاج

### 1. Install Services

```bash
sudo cp services/temporal-worker@.service /etc/systemd/system/
sudo systemctl daemon-reload
```

### 2. Start Initial Workers

```bash
./scripts/scale-workers.sh start 3
```

### 3. Enable Auto-Start

```bash
sudo systemctl enable temporal-worker@1.service
sudo systemctl enable temporal-worker@2.service
sudo systemctl enable temporal-worker@3.service
```

### 4. Set Up Monitoring

- Configure log aggregation
- Set up alerts
- Monitor metrics

### 5. Configure Auto-Scaling (Optional)

- Set up auto-scaling script
- Configure cron job
- Test scaling logic

## Example: Scaling Based on Load

```bash
#!/bin/bash
# smart-scale.sh - Intelligent worker scaling

# Get metrics
QUEUE_DEPTH=$(temporal workflow list --query "state='RUNNING'" | wc -l)
CPU_USAGE=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | sed 's/%us,//')
CURRENT_WORKERS=$(./scripts/scale-workers.sh status | grep "Active:" | awk '{print $2}')

# Scaling logic
if [ "$QUEUE_DEPTH" -gt 20 ] && [ "$CPU_USAGE" -lt 80 ]; then
  # High queue, low CPU - scale up
  NEW_COUNT=$((CURRENT_WORKERS + 1))
  [ "$NEW_COUNT" -le 10 ] && ./scripts/scale-workers.sh scale $NEW_COUNT
elif [ "$QUEUE_DEPTH" -lt 5 ] && [ "$CURRENT_WORKERS" -gt 2 ]; then
  # Low queue - scale down
  NEW_COUNT=$((CURRENT_WORKERS - 1))
  ./scripts/scale-workers.sh scale $NEW_COUNT
fi
```

## Summary / الملخص

✅ **Scalable Architecture**: Multiple worker instances
✅ **Easy Management**: systemd services + scale script
✅ **Auto-Scaling**: Optional auto-scaling support
✅ **Monitoring**: Logs and status commands
✅ **Production Ready**: Resource limits and restart policies

---

**Quick Start:**
```bash
# Start 3 workers
./scripts/scale-workers.sh start 3

# Scale to 5 workers
./scripts/scale-workers.sh scale 5

# Check status
./scripts/scale-workers.sh status
```
