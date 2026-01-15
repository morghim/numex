# Code Organization / تنظيم الكود

This document describes the clean code organization and DRY principles applied to the codebase.

## Directory Structure / هيكل المجلدات

```
opencode-github-bridge/
├── src/                    # Source code (organized modules)
│   ├── config/            # Configuration management
│   │   └── index.ts      # Centralized config with env vars
│   ├── services/         # Service modules (DRY - reusable)
│   │   ├── agent.ts      # Agent process management
│   │   ├── github.ts     # GitHub API interactions
│   │   ├── session-manager.ts  # Session storage/retrieval
│   │   └── workspace-snapshot.ts  # Workspace snapshot management
│   ├── types/            # Shared TypeScript types
│   │   └── index.ts      # All type definitions
│   ├── utils/            # Utility functions
│   │   ├── shell.ts      # Shell command utilities
│   │   └── paths.ts      # Path manipulation utilities
│   ├── webhook-server.ts # Main webhook server (refactored)
│   ├── webhook.ts        # Entry point
│   └── index.ts          # Public API exports
├── tests/                 # All test files
├── docs/                  # All documentation
├── scripts/               # Utility scripts
├── services/             # Systemd service files
└── workspace-snapshots/  # Snapshot workspaces (gitignored)
```

## DRY Principles Applied / مبادئ DRY المطبقة

### 1. Configuration Management
**Before**: Configuration scattered across files
**After**: Centralized in `src/config/index.ts`

- Single source of truth for all environment variables
- Helper functions for complex config parsing
- Type-safe configuration access

### 2. Session Management
**Before**: Duplicate session loading/saving logic
**After**: `SessionManager` service class

- Reusable session operations
- Consistent error handling
- Single implementation for all session needs

### 3. Workspace Snapshots
**Before**: Snapshot logic mixed with webhook handler
**After**: `WorkspaceSnapshotService` class

- Isolated snapshot creation/cleanup
- Reusable across different contexts
- Clear separation of concerns

### 4. Agent Management
**Before**: Agent spawning code duplicated
**After**: `AgentService` class

- Unified agent process management
- Consistent error handling
- Reusable spawn methods

### 5. GitHub Interactions
**Before**: GitHub comment posting scattered
**After**: `GitHubService` class

- Centralized GitHub API calls
- Consistent error handling
- Reusable comment posting

### 6. Utility Functions
**Before**: Helper functions duplicated
**After**: Organized utility modules

- `shell.ts`: Shell command utilities
- `paths.ts`: Path manipulation
- Reusable across all modules

## Benefits / الفوائد

### 1. Maintainability / القابلية للصيانة
- Single place to update logic
- Easier to find and fix bugs
- Clear module boundaries

### 2. Testability / القابلية للاختبار
- Services can be tested independently
- Mock dependencies easily
- Clear interfaces

### 3. Reusability / إعادة الاستخدام
- Services can be used in different contexts
- No code duplication
- Consistent behavior

### 4. Readability / القابلية للقراءة
- Clear file organization
- Self-documenting structure
- Easy to navigate

## Migration Guide / دليل الانتقال

### Old File → New Location

- `cursur-webhook.ts` → `src/webhook-server.ts` (refactored)
- Test files → `tests/`
- Documentation → `docs/`
- Service files → `services/`
- Scripts → `scripts/`

### Using the New Structure

```typescript
// Import from centralized modules
import { config } from './config';
import { sessionManager } from './services/session-manager';
import { workspaceSnapshot } from './services/workspace-snapshot';
import { agentService } from './services/agent';
import { githubService } from './services/github';
```

## Running the Refactored Code

```bash
# Development
npm run webhook:dev

# Production
npm run webhook

# Or directly
npm exec tsx src/webhook.ts
```

## Next Steps / الخطوات التالية

1. ✅ Code organized into modules
2. ✅ DRY principles applied
3. ✅ Services extracted
4. ✅ Configuration centralized
5. ⏳ Update old files to use new structure (optional)
6. ⏳ Add unit tests for services
7. ⏳ Add integration tests

## Notes / ملاحظات

- Old `cursur-webhook.ts` is backed up as `cursur-webhook.ts.backup`
- Service file updated to use new path: `src/webhook.ts`
- All functionality preserved, just better organized
