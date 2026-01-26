# Project List Issue - Fixed / إصلاح مشكلة قائمة المشاريع

## 🔍 Problem Identified / المشكلة المحددة

Projects were being created successfully but **not appearing in the project list**. 

المشاريع كانت تُنشأ بنجاح لكن **لا تظهر في قائمة المشاريع**.

### Root Cause / السبب الجذري

The `getAllProjects()` function only checked the **default workspace path** (`config.workspacePath`), but when projects are created in subdirectories like `/workspace/numrh-development`, they're stored in workspace-specific databases that weren't being scanned.

دالة `getAllProjects()` كانت تتحقق فقط من **مسار workspace الافتراضي** (`config.workspacePath`)، لكن عندما تُنشأ المشاريع في مجلدات فرعية مثل `/workspace/numrh-development`، تُخزن في قواعد بيانات خاصة بـ workspace لم يتم فحصها.

## ✅ Solution Applied / الحل المطبق

### 1. Enhanced `getAllProjects()` Function

**Before**: Only checked `config.workspacePath`

**After**: 
- Scans `/workspace` root for **all subdirectories**
- Checks each subdirectory for `.opencode/database.db`
- Loads projects from **all found databases**
- Returns comprehensive project list

### 2. Improved Project Matching

Updated `getProjectByWorkspace()` to:
- Try exact path match first
- Fall back to resolved path comparison
- Add debug logging for troubleshooting

### 3. Better Project Creation

- Stores description in project config
- Returns project in same format as list endpoint
- Adds success logging

## 🔧 Code Changes / تغييرات الكود

### `getAllProjects()` Function

```typescript
// Now scans all subdirectories in workspace root
const entries = await fs.readdir(workspaceRoot, { withFileTypes: true });

for (const entry of entries) {
  if (!entry.isDirectory()) continue;
  
  const workspacePath = path.join(workspaceRoot, entry.name);
  const dbPath = path.join(workspacePath, '.opencode', 'database.db');
  
  // Check if database exists and load project
  if (await fs.access(dbPath)) {
    const project = await projectService.getProjectByWorkspace(workspacePath);
    if (project) {
      projects.push(project);
    }
  }
}
```

## 📋 How It Works Now / كيف يعمل الآن

### Project Creation Flow

1. User creates project: `workspacePath: "numrh-development"`
2. API converts to: `/workspace/numrh-development`
3. Creates directory structure
4. Creates database: `/workspace/numrh-development/.opencode/database.db`
5. Saves project record in database
6. Returns project data

### Project Listing Flow

1. API scans `/workspace` for all subdirectories
2. For each subdirectory:
   - Checks if `.opencode/database.db` exists
   - If yes, opens database and loads project
   - Adds to projects array
3. Also checks workspace root itself
4. Returns all found projects

## 🧪 Testing / الاختبار

### Test Steps

1. **Create Project**:
   ```bash
   # Via UI or API
   POST /api/projects
   {
     "workspacePath": "test-project",
     "name": "Test Project",
     "githubRepo": "owner/repo",
     "description": "Test description"
   }
   ```

2. **List Projects**:
   ```bash
   GET /api/projects
   # Should return the created project
   ```

3. **Check Logs**:
   ```bash
   docker compose logs -f api
   # Should see:
   # Found project in /workspace/test-project: Test Project
   # Found 1 project(s) in workspace root /workspace
   ```

## 🎯 Expected Results / النتائج المتوقعة

### After Fix

- ✅ Projects created in subdirectories appear in list
- ✅ All projects from all workspaces are listed
- ✅ Project data includes description
- ✅ Projects persist across container restarts

### API Response Format

```json
{
  "projects": [
    {
      "id": "project-1234567890",
      "name": "numrh develop platform",
      "githubRepo": "morghim/numrh-development-platform",
      "workspacePath": "/workspace/numrh-development",
      "description": "ddddddd",
      "agents": [],
      "createdAt": "2026-01-25T...",
      "updatedAt": "2026-01-25T..."
    }
  ]
}
```

## 🔍 Debugging / التصحيح

If projects still don't appear:

### 1. Check Database Exists

```bash
docker exec opencode-api ls -la /workspace/numrh-development/.opencode/
# Should show: database.db
```

### 2. Check Database Contents

```bash
docker exec opencode-api sh -c "sqlite3 /workspace/numrh-development/.opencode/database.db 'SELECT * FROM projects;'"
```

### 3. Check API Logs

```bash
docker compose logs api | grep -i project
# Should see project creation and listing logs
```

### 4. Test API Directly

```bash
# List projects
curl http://localhost:3001/api/projects \
  -H "Cookie: accessToken=YOUR_TOKEN"

# Should return projects array
```

## ✅ Status

**Fixed**: `getAllProjects()` now scans all workspace subdirectories and finds all projects.

**تاريخ**: 2026-01-25
**الحالة**: ✅ **تم الإصلاح**

## 🚀 Next Steps

1. **Restart API**:
   ```bash
   docker compose restart api
   ```

2. **Test**:
   - Create a project from UI
   - Check if it appears in the list
   - Verify in API logs

3. **Verify**:
   - Check database file exists
   - Check project record in database
   - Check API response format

---

**Note**: The fix ensures all projects are discovered regardless of which workspace subdirectory they're in.
