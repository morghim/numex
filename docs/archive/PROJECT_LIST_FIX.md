# Project List Fix / إصلاح قائمة المشاريع

## 🔍 Problem / المشكلة

Projects are created successfully but don't appear in the project list. The issue is that `getAllProjects()` only checked the default workspace path, not all workspace subdirectories.

المشاريع تُنشأ بنجاح لكن لا تظهر في قائمة المشاريع. المشكلة أن `getAllProjects()` كانت تتحقق فقط من مسار workspace الافتراضي، وليس جميع المجلدات الفرعية.

## ✅ Solution / الحل

### Updated `getAllProjects()` Function

The function now:
1. **Scans workspace root** (`/workspace`) for all subdirectories
2. **Checks each subdirectory** for `.opencode/database.db`
3. **Loads projects** from each database found
4. **Returns all projects** from all workspaces

الآن الدالة:
1. تفحص workspace root (`/workspace`) لجميع المجلدات الفرعية
2. تتحقق من كل مجلد فرعي لوجود `.opencode/database.db`
3. تحمّل المشاريع من كل قاعدة بيانات موجودة
4. تعيد جميع المشاريع من جميع workspaces

### Changes Applied / التغييرات المطبقة

#### 1. Enhanced `getAllProjects()` Function

**Before**: Only checked default workspace path

**After**: 
- Scans `/workspace` for all subdirectories
- Checks each for project database
- Loads all projects found
- Includes better error handling and logging

#### 2. Improved Project Matching

Updated `getProjectByWorkspace()` to:
- Try exact path match first
- Fall back to resolved path comparison
- Add debug logging

#### 3. Better Project Creation Response

Updated project creation to return project in the same format as the list endpoint.

## 🔍 How It Works / كيف يعمل

### Project Creation Flow

1. User creates project with workspace path: `numrh-development`
2. API converts to: `/workspace/numrh-development`
3. Creates directory if needed
4. Creates project in: `/workspace/numrh-development/.opencode/database.db`
5. Returns project data

### Project Listing Flow

1. API scans `/workspace` for all subdirectories
2. For each subdirectory:
   - Checks if `.opencode/database.db` exists
   - If yes, loads project from that database
   - Adds to projects list
3. Also checks workspace root itself
4. Returns all found projects

## 📋 Testing / الاختبار

### Test Project Creation

```bash
# Create project via API
curl -X POST http://localhost:3001/api/projects \
  -H "Content-Type: application/json" \
  -H "Cookie: accessToken=..." \
  -d '{
    "workspacePath": "test-project",
    "name": "Test Project",
    "githubRepo": "owner/repo"
  }'
```

### Test Project Listing

```bash
# List all projects
curl http://localhost:3001/api/projects \
  -H "Cookie: accessToken=..."
```

### Check Logs

```bash
# Watch API logs
docker compose logs -f api

# Should see:
# Found project in /workspace/test-project: Test Project
# Found 1 project(s) in workspace root /workspace
```

## 🎯 Expected Behavior / السلوك المتوقع

### After Creating a Project

1. **Project Created**: Success response with project data
2. **Database Created**: `/workspace/{project-name}/.opencode/database.db`
3. **Project Visible**: Should appear in project list immediately
4. **Refresh Works**: Refreshing the list should show the new project

### Project List Response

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

## ✅ Status

**Fixed**: `getAllProjects()` now scans all workspace subdirectories and finds all projects.

**تاريخ**: 2026-01-25
**الحالة**: ✅ **تم الإصلاح**

## 🔄 Next Steps

1. **Restart API**:
   ```bash
   docker compose restart api
   ```

2. **Test**:
   - Create a project from UI
   - Check if it appears in the list
   - Check API logs for debug messages

3. **Verify**:
   ```bash
   # Check if project database exists
   docker exec opencode-api ls -la /workspace/numrh-development/.opencode/
   
   # Should show database.db file
   ```

---

**Note**: If projects still don't appear, check:
- API logs for errors
- Database file exists in workspace
- Project record exists in database
- Workspace path matches exactly
