# Migration Status

## ✅ Migrations Created

All three new migrations have been created and are ready to run:

### Migration Files

1. **005_subagents.sql** ✅
   - Creates `subagents` table
   - Stores subagent configurations for tasks
   - Includes indexes for efficient querying

2. **006_skills.sql** ✅
   - Creates `skills` table
   - Creates `agent_skills` mapping table
   - Stores skill definitions and references

3. **007_metrics.sql** ✅
   - Creates `agent_metrics` table
   - Creates `task_metrics` table
   - Creates `cost_metrics` table
   - Includes indexes for time-series queries

## Migration Execution

### Automatic Migration
Migrations will run automatically when:
- A project database is initialized for the first time
- Required tables are missing

The database initialization code in `src/database/db.ts` has been updated to check for the new tables and run migrations if needed.

### Manual Migration
To manually run migrations for a specific project:

```bash
npm run migrate <workspace-path>
```

Example:
```bash
npm run migrate /home/github/numrh-platform
```

Or use the existing script:
```bash
tsx scripts/run-migrations.ts <workspace-path>
```

## Migration Script

A new migration script has been created at `scripts/migrate.ts` that:
- Searches for all projects in `.opencode` directory
- Runs migrations for each project found
- Can also target a specific project if path is provided

## Verification

To verify migrations have been applied, check the database:

```sql
-- Check if new tables exist
SELECT name FROM sqlite_master WHERE type='table' AND name IN ('subagents', 'skills', 'agent_metrics', 'task_metrics', 'cost_metrics');
```

## Status

✅ **All migrations are ready and will run automatically when projects are initialized**

---

**Date**: 2026-01-23  
**Status**: ✅ Ready
