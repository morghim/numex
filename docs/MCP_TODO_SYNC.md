# MCP Todo Sync Service Documentation
# توثيق خدمة مزامنة MCP Todo

## Overview / نظرة عامة

The MCP Todo Sync Service provides bidirectional synchronization between MCP (Model Context Protocol) todo operations and the database. This allows agents using MCP tools to manage todos, with changes automatically synced to the database.

---

## Architecture / البنية المعمارية

### Current Implementation / التنفيذ الحالي

The service acts as a **bridge** between MCP operations and the database:

```
Agent (using MCP tools)
    ↓
MCP Server (external)
    ↓
MCP Todo Sync Service (this service)
    ↓
Database (SQLite)
```

### How It Works / كيف يعمل

1. **Agents use MCP tools** to create/update/delete todos
2. **MCP server** (external) receives the operations
3. **MCP server calls** `syncMCPOperation()` to sync to database
4. **Database is updated** with the changes
5. **Workflows can check** for MCP updates periodically

---

## API Reference / مرجع API

### Service Methods

#### `syncMCPOperation(workspacePath, operation)`

Syncs an MCP todo operation to the database.

**Parameters:**
- `workspacePath`: Project workspace path
- `operation`: `MCPTodoOperation` object

**Operation Types:**
- `create`: Create a new todo
- `update`: Update an existing todo
- `complete`: Mark a todo as completed
- `delete`: Delete a todo

**Example:**
```typescript
const result = await mcpTodoSyncService.syncMCPOperation(workspacePath, {
  operation: 'create',
  taskId: 'task-123',
  title: 'Implement feature X',
  description: 'Add new feature',
  status: 'pending',
  priority: 'high',
});
```

#### `getTodosForTask(workspacePath, taskId, status?)`

Gets todos for a task (for MCP server to read).

**Parameters:**
- `workspacePath`: Project workspace path
- `taskId`: Task ID
- `status`: Optional status filter

**Returns:** Array of `Todo` objects

#### `getTodoById(workspacePath, todoId)`

Gets a single todo by ID.

**Parameters:**
- `workspacePath`: Project workspace path
- `todoId`: Todo ID

**Returns:** `Todo` object or `null`

#### `checkForMCPUpdates(workspacePath, taskId, lastCheckTime)`

Checks for todos updated since last check time.

**Parameters:**
- `workspacePath`: Project workspace path
- `taskId`: Task ID
- `lastCheckTime`: Date of last check

**Returns:** Array of updated `Todo` objects

---

## Integration with MCP Server / التكامل مع MCP Server

### For MCP Server Developers

When implementing an MCP server that handles todo operations, call the sync service:

```typescript
// When agent creates a todo via MCP
await mcpTodoSyncService.syncMCPOperation(workspacePath, {
  operation: 'create',
  taskId: taskId,
  title: todoTitle,
  description: todoDescription,
  status: 'pending',
  priority: 'medium',
});

// When agent updates a todo via MCP
await mcpTodoSyncService.syncMCPOperation(workspacePath, {
  operation: 'update',
  todoId: todoId,
  status: 'completed',
});

// When agent completes a todo via MCP
await mcpTodoSyncService.syncMCPOperation(workspacePath, {
  operation: 'complete',
  todoId: todoId,
});
```

### Workflow Integration

The `todo-loop.workflow.ts` automatically checks for MCP updates:

```typescript
// Checks for MCP updates on each iteration
const mcpUpdates = await checkMCPUpdatesActivity(
  workspacePath,
  taskId,
  lastMCPCheckTime.toISOString()
);
```

---

## Temporal Activities / أنشطة Temporal

### `syncMCPTodoOperationActivity`

Syncs an MCP operation to the database (workflow-safe).

### `getTodosForMCPActivity`

Gets todos for MCP server (workflow-safe).

### `checkMCPUpdatesActivity`

Checks for MCP updates since last check (workflow-safe).

---

## Usage Examples / أمثلة الاستخدام

### Example 1: Agent Creates Todo via MCP

```typescript
// Agent uses MCP tool to create todo
// MCP server receives operation and calls:
const result = await mcpTodoSyncService.syncMCPOperation(workspacePath, {
  operation: 'create',
  taskId: 'task-123',
  title: 'Fix bug in authentication',
  priority: 'high',
});

if (result.success) {
  console.log('Todo created:', result.todo);
}
```

### Example 2: Agent Completes Todo via MCP

```typescript
// Agent uses MCP tool to complete todo
// MCP server receives operation and calls:
const result = await mcpTodoSyncService.syncMCPOperation(workspacePath, {
  operation: 'complete',
  todoId: 'todo-456',
});

if (result.success) {
  console.log('Todo completed:', result.todo);
}
```

### Example 3: Workflow Checks for MCP Updates

```typescript
// In workflow, check for MCP updates
const lastCheck = new Date(Date.now() - 60000); // 1 minute ago
const updates = await mcpTodoSyncService.checkForMCPUpdates(
  workspacePath,
  taskId,
  lastCheck
);

console.log(`Found ${updates.length} MCP updates`);
```

---

## Error Handling / معالجة الأخطاء

All methods return `MCPTodoSyncResult` with:
- `success`: Boolean indicating success
- `todo`: Todo object (if successful)
- `error`: Error message (if failed)

**Example:**
```typescript
const result = await mcpTodoSyncService.syncMCPOperation(workspacePath, operation);

if (!result.success) {
  console.error('Sync failed:', result.error);
  // Handle error
} else {
  console.log('Sync successful:', result.todo);
}
```

---

## Future Enhancements / التحسينات المستقبلية

1. **Real-time sync**: WebSocket or event-based sync instead of polling
2. **Conflict resolution**: Handle conflicts when database and MCP diverge
3. **Batch operations**: Support multiple todo operations in one call
4. **Change tracking**: Track who/what made changes (agent, MCP, manual)
5. **Sync status**: Track sync state and last sync time per todo

---

## Notes / ملاحظات

- The MCP server itself is **external** and not part of this codebase
- This service provides the **interface** for syncing MCP operations
- The actual MCP server implementation should call these methods
- Workflows can poll for updates, but real-time sync would be better

---

## Files / الملفات

- `src/services/mcp-todo-sync.service.ts` - Main sync service
- `src/temporal/activities/mcp-todo-sync.activities.ts` - Temporal activities
- `src/temporal/workflows/todo-loop.workflow.ts` - Uses sync in workflow
