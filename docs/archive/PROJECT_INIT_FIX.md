# Project Initialization Fix / إصلاح تهيئة المشروع

## 🔍 Problem / المشكلة

When creating a project from the UI with workspace path `/numrh-development`, the API returns an error:
```
Workspace path does not exist: /numrh-development ENOENT: no such file or directory
```

عند إنشاء مشروع من الواجهة بمسار workspace `/numrh-development`، يعيد API خطأ:
```
Workspace path does not exist: /numrh-development ENOENT: no such file or directory
```

## ✅ Solution / الحل

The API now automatically creates the workspace directory if:
1. The parent directory exists
2. The path is within the workspace root (`/workspace` in Docker)

الآن API ينشئ تلقائيًا مجلد workspace إذا:
1. المجلد الأب موجود
2. المسار داخل workspace root (`/workspace` في Docker)

## 🔧 Changes Applied / التغييرات المطبقة

### 1. Updated Project Creation Route

**Before**: Only checked if path exists, failed if it didn't

**After**: 
- Checks if path exists
- If not, checks if parent exists and path is within workspace root
- Automatically creates the directory if conditions are met
- Provides better error messages if creation is not possible

### 2. Updated UI Helper Text

**Before**: 
```
Path to the workspace directory (e.g., /workspace)
```

**After**:
```
Path to the workspace directory. Can be /workspace or a subdirectory like /workspace/project-name
```

## 📋 How to Use / كيفية الاستخدام

### Option 1: Use Workspace Root (Recommended for single project)
```
Workspace Path: /workspace
```

### Option 2: Use Subdirectory (Recommended for multiple projects)
```
Workspace Path: /workspace/numrh-development
```

The API will automatically create `/workspace/numrh-development` if it doesn't exist.

## 🎯 Example / مثال

### Creating a Project

1. **From UI**:
   - Workspace Path: `/workspace/numrh-development`
   - Project Name: `numrh develop platform`
   - GitHub Repo: `morghim/numrh-development-platform`
   - Description: `Development platform`

2. **What Happens**:
   - API checks if `/workspace/numrh-development` exists
   - If not, checks if `/workspace` exists (it does in Docker)
   - Creates `/workspace/numrh-development` directory
   - Initializes project with `.opencode/` structure
   - Creates database at `/workspace/numrh-development/.opencode/database.db`

## 📝 Docker Workspace Structure

In Docker, the workspace is mounted at `/workspace`:

```
/workspace/                          # Mounted from ./workspaces/numrh-platform
  ├── .opencode/                     # Project 1 (if using /workspace)
  │   ├── database.db
  │   └── snapshots/
  └── numrh-development/              # Project 2 (if using /workspace/numrh-development)
      └── .opencode/
          ├── database.db
          └── snapshots/
```

## ✅ Status

**Fixed**: Projects can now be created with subdirectory paths, and directories are auto-created when needed.

**تاريخ**: 2026-01-25
**الحالة**: ✅ **تم الإصلاح**
