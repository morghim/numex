# Update Existing Projects with GitHub Project Number and Owner

## Overview / نظرة عامة

This guide explains how to update existing projects that have `githubProjectId` but are missing `githubProjectNumber` and `githubProjectOwner` fields.

## Why This Update is Needed / لماذا هذا التحديث ضروري

The system now uses GitHub Project **number** (not ID) with `--owner` flag when adding issues to projects. This requires:
- `githubProjectNumber`: The project number (e.g., `2`)
- `githubProjectOwner`: The project owner (e.g., `morghim`)

## Methods / الطرق

### Method 1: Using CLI Command (Recommended) / الطريقة 1: استخدام أمر CLI (موصى به)

Use the `configure-github` command which automatically fetches and stores the project number and owner:

```bash
# If you already have the Project ID
npm run cli project configure-github \
  --workspace /path/to/workspace \
  --project-id PVT_kwHOBGK2Jc4BNZNC

# Or without Project ID - it will prompt you to select a project
npm run cli project configure-github \
  --workspace /path/to/workspace \
  --repo owner/repo
```

**What it does:**
1. Fetches project details from GitHub using the Project ID
2. Extracts project number (`number`) and owner (`owner.login`)
3. Saves them to the database automatically

### Method 2: Using Update Script / الطريقة 2: استخدام سكريبت التحديث

Use the automated script to update one or more projects:

```bash
# Update a single project
tsx scripts/update-projects-with-number-owner.ts /home/github/numrh-platform

# Update multiple projects
tsx scripts/update-projects-with-number-owner.ts \
  /home/github/project1 \
  /home/github/project2 \
  /home/github/project3
```

**What it does:**
1. Scans the specified workspace(s) for projects
2. Finds projects with `githubProjectId` but missing number/owner
3. Fetches details from GitHub and updates the database
4. Shows a summary of updated projects

### Method 3: Manual Update Script / الطريقة 3: سكريبت التحديث اليدوي

For a specific project, you can use the `configure-project-id.ts` script:

```bash
# Edit the script to set your workspace path and project ID
tsx scripts/configure-project-id.ts
```

## Prerequisites / المتطلبات

1. **GitHub CLI Authentication**: You must be authenticated with GitHub CLI
   ```bash
   gh auth login
   ```

2. **Project ID**: The project must have `githubProjectId` configured in the database

3. **Database Migration**: The migration `009_add_project_number_owner.sql` should have run (it runs automatically when the database is initialized)

## Verification / التحقق

After updating, verify the project has the correct values:

```bash
npm run cli project show --workspace /path/to/workspace
```

Or check the database directly:

```sql
SELECT 
  name,
  github_project_id,
  github_project_number,
  github_project_owner
FROM projects;
```

## Troubleshooting / استكشاف الأخطاء

### Error: "Failed to fetch project details"
- **Cause**: GitHub CLI not authenticated or project ID is invalid
- **Solution**: Run `gh auth login` and verify the project ID

### Error: "Project not found"
- **Cause**: Workspace path is incorrect or project doesn't exist
- **Solution**: Verify the workspace path and ensure the project was initialized

### Error: "No projects need updating"
- **Cause**: All projects already have number and owner configured, or no projects have `githubProjectId`
- **Solution**: This is normal if all projects are already updated

## Example Output / مثال على المخرجات

```
🚀 Update Projects with GitHub Project Number and Owner

============================================================

📋 Scanning projects...

📋 Found project to update: numrh-platform
   Workspace: /home/github/numrh-platform
   GitHub Project ID: PVT_kwHOBGK2Jc4BNZNC
   Missing: Number Owner

📊 Found 1 project(s) to update

============================================================

🔄 Updating project: numrh-platform
   Workspace: /home/github/numrh-platform
   Project ID: project-1234567890
   GitHub Project ID: PVT_kwHOBGK2Jc4BNZNC
   Fetching project details from GitHub...
   ✅ Found: Project #2, Owner: morghim
   ✅ Updated successfully!

============================================================
📊 Summary

✅ Successfully updated: 1
❌ Failed: 0

✅ Update complete!

📋 Updated projects can now use backlog commands:
   npm run cli backlog add --workspace <workspace-path>
```

## Next Steps / الخطوات التالية

After updating projects, you can:

1. **Add tasks to backlog**:
   ```bash
   npm run cli backlog add --workspace /path/to/workspace --title "New Task"
   ```

2. **Use smart-add**:
   ```bash
   npm run cli backlog smart-add --workspace /path/to/workspace
   ```

3. **List backlog items**:
   ```bash
   npm run cli backlog list --workspace /path/to/workspace
   ```

## Related Files / الملفات ذات الصلة

- `src/cli/commands/project.commands.ts` - CLI command implementation
- `scripts/update-projects-with-number-owner.ts` - Update script
- `scripts/configure-project-id.ts` - Manual configuration script
- `src/database/migrations/009_add_project_number_owner.sql` - Database migration
