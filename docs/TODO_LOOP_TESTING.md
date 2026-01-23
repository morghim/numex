# Todo Loop Testing Guide
# دليل اختبار حلقة المهام

## Overview / نظرة عامة

This document describes the comprehensive unit tests for the AI development loop that enforces agent completion of all todos.

## Test Structure / هيكل الاختبارات

### 1. Unit Tests for TodoService (`src/services/__tests__/todo.service.test.ts`)

Tests the business logic layer:
- ✅ Todo extraction from plan text
- ✅ Todo validation and deduplication
- ✅ Priority determination
- ✅ Getting pending/ready todos
- ✅ Dependency management
- ✅ Completion checking
- ✅ Status updates

### 2. Unit Tests for Todo Activities (`src/temporal/activities/__tests__/todo.activities.test.ts`)

Tests Temporal activity wrappers:
- ✅ `getPendingTodosActivity`
- ✅ `updateTodoStatusActivity`
- ✅ `checkTodosCompletionActivity`
- ✅ `getReadyTodosActivity`
- ✅ `checkTodoDependenciesActivity`

### 3. Unit Tests for Todo Verification (`src/temporal/activities/__tests__/todo-verification.activities.test.ts`)

Tests verification logic:
- ✅ MCP-based verification
- ✅ Agent response verification
- ✅ Completion indicator detection
- ✅ Multiple verification sources

### 4. Unit Tests for Todo Loop Workflow (`src/temporal/workflows/__tests__/todo-loop.workflow.test.ts`)

Tests workflow orchestration:
- ✅ Sequential todo processing
- ✅ Dependency respect
- ✅ Retry logic
- ✅ Parallel processing
- ✅ Completion enforcement
- ✅ Task state updates

### 5. Integration Tests (`src/__tests__/integration/todo-loop-completion.test.ts`)

Tests complete end-to-end flow:
- ✅ Full todo loop execution
- ✅ Dependency ordering
- ✅ Retry mechanisms
- ✅ Verification enforcement
- ✅ MCP update handling

## Running Tests / تشغيل الاختبارات

```bash
# Run all tests
npm test

# Run specific test file
npm test todo.service.test.ts

# Run with coverage
npm test -- --coverage

# Run in watch mode
npm test -- --watch
```

## Test Coverage / تغطية الاختبارات

### Critical Paths Tested / المسارات الحرجة المختبرة

1. **Todo Creation & Extraction**
   - Markdown parsing
   - Validation
   - Deduplication
   - Priority assignment

2. **Todo Processing Loop**
   - Getting ready todos
   - Dependency checking
   - Agent execution
   - Completion verification
   - Status updates

3. **Completion Enforcement**
   - Verification before marking done
   - Multiple verification sources
   - Retry on failure
   - Blocking after max retries

4. **Dependency Management**
   - Circular dependency prevention
   - Order enforcement
   - Ready todo detection

5. **Error Handling**
   - Non-existent todos
   - Failed verifications
   - Max iterations reached
   - Agent failures

## Test Utilities / أدوات الاختبار

### Test Database Helper (`src/__tests__/helpers/test-db.ts`)
- Creates temporary databases
- Manages test workspace cleanup
- Isolates test data

### Test Fixtures (`src/__tests__/helpers/test-fixtures.ts`)
- Creates test projects
- Creates test tasks
- Creates test todos
- Provides common test data

## Key Test Scenarios / سيناريوهات الاختبار الرئيسية

### Scenario 1: Simple Todo Completion
```
1. Create 3 pending todos
2. Process each sequentially
3. Verify completion
4. Check all completed
```

### Scenario 2: Dependency Enforcement
```
1. Create todos with dependencies (todo2 -> todo1, todo3 -> todo2)
2. Verify only todo1 is ready initially
3. Complete todo1
4. Verify todo2 becomes ready
5. Complete todo2
6. Verify todo3 becomes ready
7. Complete todo3
```

### Scenario 3: Retry Logic
```
1. Create todo
2. Agent fails first attempt
3. Retry up to max retries
4. Succeed on final attempt
5. Verify completion
```

### Scenario 4: Verification Enforcement
```
1. Create todo
2. Agent responds without completion indicators
3. Verification fails
4. Todo remains in_progress
5. Agent responds with completion
6. Verification succeeds
7. Todo marked completed
```

## Best Practices / أفضل الممارسات

1. **Isolation**: Each test uses its own database and workspace
2. **Cleanup**: All test artifacts are cleaned up after tests
3. **Fixtures**: Reusable test data creation helpers
4. **Mocking**: Activities are mocked for workflow tests
5. **Coverage**: All critical paths are tested

## Continuous Integration / التكامل المستمر

Tests should run:
- ✅ On every commit
- ✅ Before merging PRs
- ✅ In CI/CD pipeline
- ✅ With coverage reporting

## Future Enhancements / التحسينات المستقبلية

1. **Performance Tests**: Test with large numbers of todos
2. **Concurrency Tests**: Test parallel processing edge cases
3. **Stress Tests**: Test system under load
4. **E2E Tests**: Test with real Temporal server
5. **Visualization**: Test result visualization
