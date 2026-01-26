# Backlog Auto Processor Setup
# إعداد معالج Backlog التلقائي

## Overview / نظرة عامة

The platform now automatically processes backlog items from GitHub Projects. The backlog processor workflow picks up items from the backlog, processes them using agents, and updates their status.

المنصة الآن تعالج عناصر Backlog تلقائياً من GitHub Projects. معالج Backlog يلتقط العناصر من Backlog ويعالجها باستخدام الوكلاء ويحدث حالتها.

## Components / المكونات

### 1. Backlog Processor Workflow
- **Location:** `src/temporal/workflows/backlog-processor.workflow.ts`
- **Function:** Processes backlog items automatically
- **Features:**
  - Syncs backlog from GitHub Projects
  - Processes each item
  - Updates issue status
  - Assigns to appropriate agents

### 2. Backlog Processor Activities
- **Location:** `src/temporal/activities/backlog-processor.activities.ts`
- **Functions:**
  - `syncBacklogFromGitHub` - Gets backlog items
  - `processBacklogItem` - Processes individual items
  - `updateIssueStatus` - Updates GitHub issue status

### 3. Auto Backlog Processor Script
- **Location:** `scripts/auto-backlog-processor.ts`
- **Function:** Continuously runs backlog processing cycles
- **Interval:** Configurable (default: 60 minutes)

### 4. API Endpoints
- **POST** `/api/backlog/process` - Start backlog processing
- **GET** `/api/backlog/status/:workflowId` - Get processing status

## Usage / الاستخدام

### Manual Start
```bash
# Start single processing cycle
docker compose exec api bash -c "cd /app && node --loader tsx/esm scripts/start-backlog-processor.ts"

# Or via API
curl -X POST http://localhost:3001/api/backlog/process \
  -H "Content-Type: application/json" \
  -d '{
    "projectId": "PVT_kwHOBGK2Jc4BNZNC",
    "owner": "morghim",
    "maxItems": 50,
    "autoAssign": true
  }'
```

### Automatic Continuous Processing
```bash
# Start auto processor service
docker compose -f docker-compose.yml -f docker-compose.backlog-processor.yml up -d backlog-processor

# Or run directly
./scripts/start-backlog-auto.sh
```

### Environment Variables
- `GITHUB_PROJECT_ID` - GitHub Project ID (default: PVT_kwHOBGK2Jc4BNZNC)
- `GITHUB_OWNER` - GitHub owner (default: morghim)
- `BACKLOG_PROCESS_INTERVAL` - Processing interval in minutes (default: 60)
- `TEMPORAL_ADDRESS` - Temporal server address
- `TEMPORAL_TASK_QUEUE` - Task queue name

## How It Works / كيف يعمل

1. **Sync Backlog** - Fetches backlog items from GitHub Project
2. **Process Items** - For each item:
   - Moves to "In Progress"
   - Analyzes requirements
   - Determines work type (docker, api, frontend, etc.)
   - Executes appropriate handler
   - Assigns to agent if auto-assign enabled
3. **Update Status** - Updates GitHub issue status:
   - "Done" if successful
   - "Backlog" or "Blocked" if failed

## Work Types / أنواع العمل

The processor automatically categorizes backlog items:

- **docker** - Docker/container improvements
- **api** - API/backend improvements
- **frontend** - Frontend/UI improvements
- **database** - Database/migration improvements
- **testing** - Testing framework improvements
- **monitoring** - Monitoring/analytics improvements
- **general** - General improvements

## Status / الحالة

✅ **Implemented:**
- Backlog processor workflow
- Backlog processor activities
- Auto processor script
- API endpoints
- Docker service configuration

✅ **Features:**
- Automatic backlog syncing
- Item processing
- Status updates
- Agent assignment
- Error handling
- Continuous processing

## Next Steps / الخطوات التالية

1. **Start the processor:**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.backlog-processor.yml up -d backlog-processor
   ```

2. **Monitor processing:**
   - Check Temporal UI: http://localhost:8080
   - Check logs: `docker compose logs backlog-processor -f`
   - Check API status: `GET /api/backlog/status/:workflowId`

3. **Verify backlog items are being processed:**
   - Check GitHub Project for status changes
   - Check issue comments for updates
   - Monitor agent activity

## Troubleshooting / حل المشاكل

### Processor not starting
- Check Temporal connection
- Verify GitHub token is set
- Check project ID is correct

### Items not processing
- Verify items are in "Backlog" status
- Check workflow logs in Temporal UI
- Verify agent workers are running

### Status not updating
- Check GitHub permissions
- Verify project field configuration
- Check activity logs

---

**Status:** ✅ Ready to use
**Last Updated:** January 26, 2026
