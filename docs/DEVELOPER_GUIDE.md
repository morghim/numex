# Developer Guide / دليل المطور
# OpenCode GitHub Bridge

## Architecture Overview / نظرة عامة على البنية

### System Layers

```
┌─────────────────────────────────────┐
│         CLI Layer                   │
│    (Commander.js Commands)          │
└─────────────────────────────────────┘
              ↓
┌─────────────────────────────────────┐
│      Services Layer                  │
│  (Business Logic)                    │
└─────────────────────────────────────┘
              ↓
┌─────────────────────────────────────┐
│    Repository Layer                  │
│  (Data Access)                       │
└─────────────────────────────────────┘
              ↓
┌─────────────────────────────────────┐
│     Database Layer                  │
│  (SQLite)                           │
└─────────────────────────────────────┘
              ↓
┌─────────────────────────────────────┐
│    Temporal Layer                   │
│  (Workflows & Activities)           │
└─────────────────────────────────────┘
```

---

## Code Organization / تنظيم الكود

### Directory Structure

```
src/
├── cli/                    # CLI commands
│   ├── commands/          # Command implementations
│   └── utils/             # CLI utilities
├── config/                # Configuration
├── database/              # Database layer
│   ├── migrations/       # Schema migrations
│   └── repositories/      # Repository pattern
├── services/              # Business logic
├── temporal/              # Temporal integration
│   ├── activities/       # Temporal activities
│   ├── workflows/        # Temporal workflows
│   └── workers/          # Temporal workers
└── utils/                # Shared utilities
```

---

## Adding New Features / إضافة ميزات جديدة

### Adding a New Service

1. **Create Service File**
   ```typescript
   // src/services/my-service.ts
   export class MyService {
     // Implementation
   }
   export const myService = new MyService();
   ```

2. **Create Repository (if needed)**
   ```typescript
   // src/database/repositories/my.repository.ts
   export class MyRepository {
     // Database operations
   }
   ```

3. **Add to Services**
   - Import in `src/index.ts`
   - Use in other services

### Adding a New CLI Command

1. **Create Command File**
   ```typescript
   // src/cli/commands/my.commands.ts
   export function registerMyCommands(program: Command) {
     program.command('my')
       .action(async () => {
         // Command logic
       });
   }
   ```

2. **Register in CLI**
   ```typescript
   // src/cli/index.ts
   import { registerMyCommands } from './commands/my.commands';
   registerMyCommands(program);
   ```

### Adding a New Temporal Activity

1. **Create Activity File**
   ```typescript
   // src/temporal/activities/my.activities.ts
   export async function myActivity(input: any): Promise<any> {
     // Activity logic
   }
   ```

2. **Register in Worker**
   ```typescript
   // src/temporal/workers/main.worker.ts
   import { myActivity } from '../activities/my.activities';
   
   activities: {
     myActivity,
     // ... other activities
   }
   ```

### Adding a New Workflow

1. **Create Workflow File**
   ```typescript
   // src/temporal/workflows/my.workflow.ts
   import { proxyActivities } from '@temporalio/workflow';
   
   export async function myWorkflow(input: any): Promise<any> {
     // Workflow logic
   }
   ```

2. **Export in Index**
   ```typescript
   // src/temporal/workflows/index.ts
   export { myWorkflow } from './my.workflow';
   ```

---

## Database Schema / مخطط قاعدة البيانات

### Tables

- **projects** - Project metadata
- **agents** - Agent configurations
- **tasks** - Task information
- **sessions** - Agent sessions
- **knowledge_base** - Shared knowledge
- **sync_state** - Sync status

### Migrations

Add new migrations in `src/database/migrations/`:
- Name: `002_<description>.sql`
- Run with: `npm run migrate`

---

## Testing / الاختبار

### Unit Tests

```typescript
// tests/unit/my-service.test.ts
import { describe, it, expect } from 'vitest';
import { myService } from '../../src/services/my-service';

describe('MyService', () => {
  it('should do something', () => {
    // Test
  });
});
```

### Integration Tests

Test service interactions:
```typescript
// tests/integration/project.test.ts
describe('Project Integration', () => {
  it('should create project with agents', async () => {
    // Test
  });
});
```

---

## Best Practices / أفضل الممارسات

### Code Style

1. **TypeScript Strict Mode** - Always enabled
2. **No `any` Types** - Use proper types
3. **Error Handling** - Use `ApiError` and `toApiError()` in API routes; wrap handlers with `asyncHandler`; in catch use `logger` and `throw toApiError(err, message, status, code)` or `next(apiErr)`. See [CATCH_THROW_NORMALIZATION.md](CATCH_THROW_NORMALIZATION.md) and `src/utils/errors.ts`.
4. **Logging** - Use structured logging
5. **Documentation** - JSDoc comments

### Patterns

1. **Repository Pattern** - Data access abstraction
2. **Service Layer** - Business logic separation
3. **Dependency Injection** - Pass dependencies
4. **Error Classes** - Custom error types
5. **Validation** - Use Zod schemas

### Temporal Best Practices

1. **Deterministic Workflows** - No Date.now(), Math.random()
2. **Activities for Side Effects** - All I/O in activities
3. **Retry Logic** - Configure in activity options
4. **Timeouts** - Set appropriate timeouts
5. **Error Handling** - Proper error propagation

---

## Debugging / التصحيح

### CLI Debugging

```bash
# Verbose output
DEBUG=* npm run cli <command>

# Check logs
npm run cli system logs
```

### Temporal Debugging

1. **Temporal UI** - http://localhost:8080
2. **Workflow History** - View execution history
3. **Activity Logs** - Check activity execution
4. **Worker Logs** - Check worker output

### Database Debugging

```bash
# Use SQLite CLI
sqlite3 ./workspaces/my-project/.opencode/database.db

# Query examples
SELECT * FROM projects;
SELECT * FROM agents;
SELECT * FROM tasks;
```

---

## Performance / الأداء

### Optimization Tips

1. **Database Indexes** - Already added in migrations
2. **Connection Pooling** - SQLite handles this
3. **Batch Operations** - Group database operations
4. **Caching** - Cache frequently accessed data
5. **Lazy Loading** - Load data when needed

---

## Security / الأمان

### Security Considerations

1. **Input Validation** - Always validate user input
2. **SQL Injection** - Use prepared statements (already done)
3. **Path Traversal** - Validate file paths
4. **Environment Variables** - Don't commit secrets
5. **Workspace Isolation** - Agents work in snapshots

---

## Contributing / المساهمة

### Development Workflow

1. Create feature branch
2. Implement feature
3. Add tests
4. Update documentation
5. Submit PR

### Code Review Checklist

- [ ] Code follows style guide
- [ ] Tests pass
- [ ] Documentation updated
- [ ] No breaking changes (or documented)
- [ ] Error handling implemented
- [ ] Logging added

---

*For API documentation, see code comments and JSDoc*
