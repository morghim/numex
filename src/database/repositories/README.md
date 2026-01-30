
# Repository Pattern Implementation

Clean, organized repository architecture following best practices and SOLID principles.

## 📁 Structure

```
repositories/
├── base/
│   ├── types.ts                     # Common types and interfaces
│   ├── BaseRepository.ts            # Generic base repository class
│   └── UnitOfWork.ts               # Transaction management
├── interfaces/
│   ├── IRepository.ts              # Generic repository interface
│   ├── ITodoRepository.ts          # Todo-specific interface
│   ├── ITaskRepository.ts          # Task-specific interface
│   └── IProjectRepository.ts       # Project-specific interface
├── specifications/
│   ├── ISpecification.ts           # Specification pattern base
│   └── TodoSpecifications.ts       # Pre-built todo specifications
├── __tests__/
│   └── BaseRepository.test.ts      # Comprehensive tests
├── TodoRepository.new.ts           # Refactored todo repository
├── RepositoryFactory.ts            # Dependency injection factory
├── index.ts                        # Central exports
└── README.md                       # This file
```

## 🎯 Design Patterns Used

### 1. Repository Pattern
Abstracts data access logic, providing a collection-like interface.

```typescript
const todoRepo = factory.createTodoRepository();
const todos = await todoRepo.findByStatus('pending');
```

### 2. Generic Repository Pattern
Base interface that all repositories extend.

```typescript
interface IRepository<T, TId> {
  findById(id: TId): Promise<T | null>;
  findAll(options?: QueryOptions): Promise<T[]>;
  create(data: Partial<T>): Promise<T>;
  update(id: TId, data: Partial<T>): Promise<T | null>;
  delete(id: TId): Promise<boolean>;
  // ... more methods
}
```

### 3. Specification Pattern
Encapsulates query logic that can be reused and composed.

```typescript
const highPriority = new TodoByPrioritySpecification('high');
const pending = new TodoByStatusSpecification('pending');
const spec = highPriority.and(pending);

const todos = await todoRepo.findBySpecification(spec);
```

### 4. Unit of Work Pattern
Manages transactions across multiple repositories.

```typescript
const uow = factory.createUnitOfWork();

await uow.executeInTransaction(async () => {
  await todoRepo.create(todoData);
  await taskRepo.update(taskId, taskData);
  // Both operations committed together or rolled back on error
});
```

### 5. Factory Pattern
Centralized creation of repository instances.

```typescript
const factory = RepositoryFactory.getInstance(dbManager);
const todoRepo = factory.createTodoRepository();
```

## 🚀 Quick Start

### Basic Usage

```typescript
import { RepositoryFactory } from './database/repositories';
import { DatabaseManager } from './database/db';

// Initialize
const dbManager = new DatabaseManager();
const factory = RepositoryFactory.getInstance(dbManager);

// Create repository
const todoRepo = factory.createTodoRepository();

// Create a todo
const todo = await todoRepo.create({
  taskId: 'task-1',
  projectId: 'project-1',
  title: 'Implement feature',
  priority: 'high',
});

// Find todos
const pending = await todoRepo.findPending();
const byStatus = await todoRepo.findByStatus('in_progress');

// Update todo
await todoRepo.updateStatus(todo.id, 'completed');

// Complex queries with specifications
const spec = new TodoByPrioritySpecification('high')
  .and(new TodoByStatusSpecification('pending'));
const urgentTodos = await todoRepo.findBySpecification(spec);
```

### Using Transactions

```typescript
import { logger } from '../../utils/logger.js';

const uow = factory.createUnitOfWork();
const todoRepo = factory.createTodoRepository();
const taskRepo = factory.createTaskRepository();

try {
  await uow.executeInTransaction(async () => {
    // Create multiple todos
    await todoRepo.create(todo1Data);
    await todoRepo.create(todo2Data);
    
    // Update task
    await taskRepo.updateStatus(taskId, 'in_progress');
    
    // All operations committed together
  });
  
  // Transaction completed successfully
} catch (err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  logger.error('Transaction rolled back', { error: msg });
  throw err;
}
```

### Advanced Queries with Specifications

```typescript
// Find high priority pending todos for specific agent
const spec = findUrgentTodosForAgent('agent-123');
const urgentTodos = await todoRepo.findBySpecification(spec);

// Find actionable todos
const actionableSpec = findActionableTodos();
const actionable = await todoRepo.findBySpecification(actionableSpec);

// Custom complex query
const customSpec = new TodoByStatusSpecification('pending')
  .and(new TodoByPrioritySpecification('critical'))
  .and(new TodoUnassignedSpecification());
  
const criticalUnassigned = await todoRepo.findBySpecification(customSpec);
```

## 📝 Creating New Repositories

### 1. Define Interface

```typescript
// interfaces/IMyRepository.ts
export interface MyEntity {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IMyRepository extends IRepository<MyEntity> {
  // Custom methods
  findByName(name: string): Promise<MyEntity | null>;
  findActive(): Promise<MyEntity[]>;
}
```

### 2. Implement Repository

```typescript
// MyRepository.ts
export class MyRepository 
  extends BaseRepository<MyEntity, string>
  implements IMyRepository 
{
  constructor(dbManager: DatabaseManager) {
    super(dbManager.getDatabase(), 'my_table');
  }

  protected mapRowToEntity(row: any): MyEntity {
    return {
      id: row.id,
      name: row.name,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  protected mapEntityToRow(entity: Partial<MyEntity>): any {
    return {
      id: entity.id,
      name: entity.name,
      created_at: entity.createdAt?.toISOString(),
      updated_at: entity.updatedAt?.toISOString(),
    };
  }

  protected validate(data: Partial<MyEntity>): ValidationError[] {
    const errors = super.validate(data);
    
    if ('name' in data && !data.name) {
      errors.push({
        field: 'name',
        message: 'Name is required',
      });
    }
    
    return errors;
  }

  // Implement custom methods
  async findByName(name: string): Promise<MyEntity | null> {
    return this.findOne({ name } as Partial<MyEntity>);
  }

  async findActive(): Promise<MyEntity[]> {
    const sql = `SELECT * FROM ${this.tableName} WHERE active = 1`;
    const rows = await this.raw(sql);
    return rows.map(row => this.mapRowToEntity(row));
  }
}
```

### 3. Add to Factory

```typescript
// RepositoryFactory.ts
createMyRepository(): IMyRepository {
  if (!this.myRepository) {
    this.myRepository = new MyRepository(this.dbManager);
  }
  return this.myRepository;
}
```

## 🧪 Testing

All repositories have comprehensive test coverage:

```bash
npm test src/database/repositories/__tests__/
```

### Writing Tests

```typescript
import { describe, it, expect, beforeEach } from 'vitest';

describe('MyRepository', () => {
  let db: Database.Database;
  let repository: MyRepository;

  beforeEach(() => {
    db = new Database(':memory:');
    // Setup schema
    repository = new MyRepository(db, 'my_table');
  });

  it('should create entity', async () => {
    const entity = await repository.create({ name: 'Test' });
    expect(entity.id).toBeDefined();
    expect(entity.name).toBe('Test');
  });

  // More tests...
});
```

## 🎨 Best Practices

### 1. Always Use Interfaces

```typescript
// ✅ Good - depends on interface
function processData(repo: ITodoRepository) {
  return repo.findPending();
}

// ❌ Bad - depends on concrete class
function processData(repo: TodoRepository) {
  return repo.findPending();
}
```

### 2. Use Transactions for Multiple Operations

```typescript
// ✅ Good - atomic operation
await uow.executeInTransaction(async () => {
  await repo1.create(data1);
  await repo2.create(data2);
});

// ❌ Bad - not atomic
await repo1.create(data1);
await repo2.create(data2); // May fail leaving inconsistent state
```

### 3. Use Specifications for Complex Queries

```typescript
// ✅ Good - reusable, testable, composable
const spec = new HighPrioritySpec().and(new PendingSpec());
const todos = await repo.findBySpecification(spec);

// ❌ Bad - hard to test, not reusable
const todos = await repo.raw(
  'SELECT * FROM todos WHERE priority = ? AND status = ?',
  ['high', 'pending']
);
```

### 4. Validate in Repository

```typescript
protected validate(data: Partial<Todo>): ValidationError[] {
  const errors = super.validate(data);
  
  // Business rules
  if (data.priority === 'critical' && !data.assignedAgent) {
    errors.push({
      field: 'assignedAgent',
      message: 'Critical todos must be assigned',
    });
  }
  
  return errors;
}
```

## 📊 Features

- ✅ **Type Safety** - Full TypeScript support
- ✅ **Testability** - Easy to mock and test
- ✅ **Flexibility** - Swap implementations easily
- ✅ **Transactions** - Unit of Work pattern
- ✅ **Complex Queries** - Specification pattern
- ✅ **Pagination** - Built-in pagination support
- ✅ **Validation** - Data validation in repository layer
- ✅ **Error Handling** - Custom error types
- ✅ **Clean Code** - SOLID principles
- ✅ **Documentation** - Comprehensive docs and examples

## 🔄 Migration from Legacy Repositories

The legacy repositories are still available for backward compatibility:

```typescript
import { 
  LegacyTodoRepository,
  LegacyTaskRepository 
} from './database/repositories';
```

Gradually migrate to new pattern:

1. Update one service at a time
2. Use factory to create new repositories
3. Replace legacy repository calls
4. Test thoroughly
5. Remove legacy imports

## 📚 Additional Resources

- [Repository Pattern Explained](https://martinfowler.com/eaaCatalog/repository.html)
- [Specification Pattern](https://en.wikipedia.org/wiki/Specification_pattern)
- [Unit of Work Pattern](https://martinfowler.com/eaaCatalog/unitOfWork.html)
- [SOLID Principles](https://en.wikipedia.org/wiki/SOLID)

## 🤝 Contributing

When adding new repositories:

1. Create interface in `interfaces/`
2. Implement extending `BaseRepository`
3. Add to `RepositoryFactory`
4. Write comprehensive tests
5. Update this README

---

**Status:** ✅ Production Ready  
**Version:** 1.0.0  
**Last Updated:** January 24, 2026
