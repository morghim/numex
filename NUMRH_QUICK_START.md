# Numrh Workspace - Quick Start / بدء سريع لـ Workspace Numrh

## 🚀 Quick Commands / الأوامر السريعة

### Start Task / بدء مهمة
```bash
npm run cli task start <task-id> --workspace ./workspaces/numrh-platform
```

### View Logs / عرض السجلات
```bash
docker-compose logs -f temporal-worker
```

### List Tasks / عرض المهام
```bash
npm run cli task list --workspace ./workspaces/numrh-platform
```

---

## 📋 Complete Workflow / سير العمل الكامل

### Terminal 1: Start Task
```bash
# List tasks first
npm run cli task list --workspace ./workspaces/numrh-platform

# Start a task
npm run cli task start <task-id> --workspace ./workspaces/numrh-platform

# Or start multiple backlog tasks
npm run cli task start-backlog --workspace ./workspaces/numrh-platform --limit 5
```

### Terminal 2: Watch Logs
```bash
# Follow logs in real-time
docker-compose logs -f temporal-worker

# Or view last 100 lines
docker-compose logs --tail 100 temporal-worker
```

### Terminal 3: Monitor Progress (Optional)
```bash
# Analyze task execution
npm run cli task analyze <task-id> --workspace ./workspaces/numrh-platform

# Or check status
npm run cli status tasks --workspace ./workspaces/numrh-platform
```

---

## 🔍 Useful Log Commands / أوامر السجلات المفيدة

```bash
# Real-time logs
docker-compose logs -f temporal-worker

# Last 50 lines
docker-compose logs --tail 50 temporal-worker

# With timestamps
docker-compose logs -f --timestamps temporal-worker

# Filter by keyword
docker-compose logs temporal-worker | grep "Workflow"

# Filter errors
docker-compose logs temporal-worker | grep -i error

# Save to file
docker-compose logs temporal-worker > logs.txt
```

---

## ✅ Checklist / قائمة التحقق

- [ ] Docker services running: `docker-compose ps`
- [ ] Workspace exists: `ls -la ./workspaces/numrh-platform`
- [ ] Tasks available: `npm run cli task list --workspace ./workspaces/numrh-platform`
- [ ] Start task: `npm run cli task start <task-id> --workspace ./workspaces/numrh-platform`
- [ ] Watch logs: `docker-compose logs -f temporal-worker`

---

## 🎯 Example Session / مثال على جلسة

```bash
# Step 1: Check services
docker-compose ps

# Step 2: List tasks
npm run cli task list --workspace ./workspaces/numrh-platform

# Step 3: Start task (copy task ID from step 2)
npm run cli task start abc123def456 --workspace ./workspaces/numrh-platform

# Step 4: In another terminal, watch logs
docker-compose logs -f temporal-worker

# Step 5: Monitor progress
npm run cli task analyze abc123def456 --workspace ./workspaces/numrh-platform
```

---

For detailed guide, see `docs/NUMRH_WORKSPACE_GUIDE.md`
