# Quick Start: Temporal Worker Scaling
# البدء السريع: توسيع عمال Temporal

## Quick Setup / الإعداد السريع

### 1. Install Services

```bash
# Install systemd service files
sudo ./scripts/install-worker-services.sh
```

### 2. Start Workers

```bash
# Start 3 workers (default)
./scripts/scale-workers.sh start 3

# Or start individually
sudo systemctl start temporal-worker@1.service
sudo systemctl start temporal-worker@2.service
sudo systemctl start temporal-worker@3.service
```

### 3. Enable Auto-Start

```bash
# Enable workers to start on boot
sudo systemctl enable temporal-worker@1.service
sudo systemctl enable temporal-worker@2.service
sudo systemctl enable temporal-worker@3.service
```

## Common Commands / الأوامر الشائعة

### Start/Stop

```bash
# Start 5 workers
./scripts/scale-workers.sh start 5

# Stop all workers
./scripts/scale-workers.sh stop

# Restart workers
./scripts/scale-workers.sh restart 3
```

### Scale

```bash
# Scale to 5 workers
./scripts/scale-workers.sh scale 5

# Scale to 1 worker
./scripts/scale-workers.sh scale 1
```

### Status

```bash
# Check worker status
./scripts/scale-workers.sh status

# View logs
sudo journalctl -u temporal-worker@1.service -f
```

## Production Example / مثال للإنتاج

```bash
# 1. Install services
sudo ./scripts/install-worker-services.sh

# 2. Start 3 workers
./scripts/scale-workers.sh start 3

# 3. Enable auto-start
sudo systemctl enable temporal-worker@{1..3}.service

# 4. Monitor
./scripts/scale-workers.sh status

# 5. Scale up if needed
./scripts/scale-workers.sh scale 5
```

## Troubleshooting / حل المشاكل

### Worker Not Starting

```bash
# Check logs
sudo journalctl -u temporal-worker@1.service -n 50

# Check Temporal server
curl http://localhost:7233/health
```

### Scale Issues

```bash
# Check current status
./scripts/scale-workers.sh status

# Restart all
./scripts/scale-workers.sh restart
```

---

**Full Documentation**: See `docs/TEMPORAL_WORKER_SCALING.md`
