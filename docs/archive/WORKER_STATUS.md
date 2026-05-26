# Temporal Workers Status
# حالة عمال Temporal

## Current Status / الحالة الحالية

✅ **2 Workers Running**

### Worker Instances

- **Worker 1**: Running (PID: see process list)
  - Log: `worker-1.log`
  - Status: Active
  - Instance ID: 1

- **Worker 2**: Running (PID: see process list)
  - Log: `worker-2.log`
  - Status: Active
  - Instance ID: 2

## Verification / التحقق

### Check Running Workers

```bash
# Count active workers
ps aux | grep "WORKER_INSTANCE" | grep -v grep | wc -l

# View worker processes
ps aux | grep "npm run worker\|tsx.*worker" | grep -v grep
```

### Check Logs

```bash
# Worker 1 logs
tail -f worker-1.log

# Worker 2 logs
tail -f worker-2.log

# Both workers
tail -f worker-*.log
```

### Check Temporal Connection

Workers should show:
- ✅ Connected to Temporal server
- ✅ Registered activities
- ✅ Registered workflows
- ✅ Waiting for work

## Management / الإدارة

### Stop Workers

```bash
# Stop all workers
pkill -f "WORKER_INSTANCE"

# Or stop individually
pkill -f "WORKER_INSTANCE=1"
pkill -f "WORKER_INSTANCE=2"
```

### Restart Workers

```bash
# Stop current workers
pkill -f "WORKER_INSTANCE"

# Start 2 workers again
cd /home/github/opencode-github-bridge
NODE_ENV=production WORKER_INSTANCE=1 npm run worker > worker-1.log 2>&1 &
NODE_ENV=production WORKER_INSTANCE=2 npm run worker > worker-2.log 2>&1 &
```

## Next Steps / الخطوات التالية

1. ✅ Workers are running
2. Monitor logs for any errors
3. Test workflow execution
4. Scale up/down as needed

---

**Status**: ✅ 2 workers active and running
