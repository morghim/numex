# API Reference / مرجع API
# OpenCode GitHub Bridge

## Services API / واجهة برمجة الخدمات

### ProjectService

```typescript
class ProjectService {
  // Create project with agents
  async createProject(
    name: string,
    githubRepo: string,
    workspacePath: string,
    githubProjectId: string | null,
    analysis: CodebaseAnalysis,
    agents: AgentSetup[]
  ): Promise<ProjectWithAgents>

  // Get project by workspace
  async getProjectByWorkspace(workspacePath: string): Promise<ProjectWithAgents | null>

  // List all projects
  async listProjects(): Promise<any[]>
}
```

### TaskService

```typescript
class TaskService {
  // Create task
  async createTask(workspacePath: string, input: CreateTaskInput): Promise<Task>

  // Get task
  async getTask(workspacePath: string, taskId: string): Promise<TaskWithAgent | null>

  // Get tasks by project
  async getTasksByProject(workspacePath: string, state?: string): Promise<TaskWithAgent[]>

  // Update task state
  async updateTaskState(workspacePath: string, taskId: string, newState: string): Promise<Task | null>

  // Assign task to agent
  async assignTask(workspacePath: string, taskId: string, agentId: string): Promise<Task | null>
}
```

### AgentService

```typescript
class AgentService {
  // Get agents
  async getAgents(workspacePath: string, enabledOnly?: boolean): Promise<Agent[]>

  // Get agent by ID
  async getAgent(workspacePath: string, agentId: string): Promise<Agent | null>

  // Get agent by type
  async getAgentByType(workspacePath: string, type: string): Promise<Agent | null>

  // Match agent to task
  async matchAgentToTask(workspacePath: string, task: Task): Promise<AgentMatchResult>

  // Enable/disable agent
  async setAgentEnabled(workspacePath: string, agentId: string, enabled: boolean): Promise<Agent | null>
}
```

### KnowledgeBaseService

```typescript
class KnowledgeBaseService {
  // Add entry
  async addEntry(workspacePath: string, input: CreateKnowledgeBaseInput): Promise<KnowledgeBaseEntry>

  // Get entries by project
  async getEntriesByProject(workspacePath: string, contentType?: string): Promise<KnowledgeBaseEntry[]>

  // Get entries by task
  async getEntriesByTask(workspacePath: string, taskId: string): Promise<KnowledgeBaseEntry[]>

  // Get task context
  async getTaskContext(workspacePath: string, taskId: string): Promise<KnowledgeBaseEntry[]>

  // Search entries
  async searchEntries(workspacePath: string, query: string, contentType?: string): Promise<KnowledgeBaseEntry[]>
}
```

### SyncService

```typescript
class SyncService {
  // Sync from GitHub
  async syncFromGitHub(workspacePath: string): Promise<SyncResult>

  // Sync to GitHub
  async syncToGitHub(workspacePath: string, taskId: string): Promise<void>

  // Get sync state
  async getSyncState(workspacePath: string): Promise<SyncState | null>
}
```

---

## Repository API / واجهة برمجة المستودع

### ProjectRepository

```typescript
class ProjectRepository {
  create(input: CreateProjectInput): Project
  getById(id: string): Project | null
  getByName(name: string): Project | null
  getAll(includeInactive?: boolean): Project[]
  update(id: string, updates: Partial<CreateProjectInput>): Project | null
  delete(id: string): void
}
```

### TaskRepository

```typescript
class TaskRepository {
  create(input: CreateTaskInput): Task
  getById(id: string): Task | null
  getByGitHubItemId(githubItemId: string): Task | null
  getByProject(projectId: string, state?: string): Task[]
  update(id: string, updates: Partial<CreateTaskInput>): Task | null
  delete(id: string): void
}
```

### AgentRepository

```typescript
class AgentRepository {
  create(input: CreateAgentInput): Agent
  getById(id: string): Agent | null
  getByProjectAndType(projectId: string, type: string): Agent | null
  getByProject(projectId: string, enabledOnly?: boolean): Agent[]
  update(id: string, updates: Partial<CreateAgentInput>): Agent | null
  delete(id: string): void
}
```

---

## Git worktree utilities / أدوات عمل الشجرة

**Location**: `src/utils/git-worktree.ts`

### createWorktree

Creates a worktree at the given path for the given branch. Optionally enforces that the branch already exists (strict mode).

```typescript
async function createWorktree(
  baseRepoPath: string,
  worktreePath: string,
  branchName: string,
  baseBranch?: string,
  requireExistingBranch?: boolean  // optional; default false
): Promise<void>
```

- **requireExistingBranch** (optional): When `true`, throws if `branchName` does not exist locally or on `origin`; does not create a new branch. Default `false` for backward compatibility. See `docs/CREATE_WORKTREE_STRICT_MODE.md`.

### createWorktreeOnRemoteBranch

Creates a worktree directly on a remote branch (e.g. `origin/feature-branch`). Validates `remoteBranch` format and checks branch existence on the remote via `git ls-remote` before fetch.

```typescript
async function createWorktreeOnRemoteBranch(
  baseRepoPath: string,
  worktreePath: string,
  remoteBranch: string,   // format: remote/branch (e.g. origin/feature-branch)
  localBranchName?: string
): Promise<void>
```

### Errors thrown by git-worktree

| Function | Error message (pattern) | When |
|----------|--------------------------|------|
| **createWorktree** | `Branch '<branch>' does not exist locally or on origin.` | `requireExistingBranch === true` and branch missing locally and on origin |
| **createWorktree** | `Failed to create worktree at <path>: ...` | `git worktree add` fails |
| **createWorktree** | `Failed to remove stale directory: <path> still exists after cleanup` | Stale path could not be removed |
| **createWorktree** | `Failed to cleanup stale directory at <path>: ...` | Cleanup of non-worktree directory failed |
| **createWorktreeOnRemoteBranch** | `Invalid remoteBranch "<value>": expected format remote/branch (e.g. origin/feature-branch) with non-empty remote and branch.` | Malformed or empty `remoteBranch` |
| **createWorktreeOnRemoteBranch** | `Branch '<branch>' does not exist on remote '<remote>'.` | `git ls-remote` succeeded but ref not found |
| **createWorktreeOnRemoteBranch** | `Could not reach remote '<remote>' to verify branch (network or remote error): ...` | `git ls-remote` failed (network, auth, timeout) |
| **createWorktreeOnRemoteBranch** | `BRANCH_ALREADY_CHECKED_OUT: ...` | Branch is already checked out in another worktree |

See also: `docs/PR_SNAPSHOT_OPTIMIZATION.md`, `docs/CREATE_WORKTREE_STRICT_MODE.md`, `docs/FILES_TO_INSPECT_WORKTREE.md`.

---

## Temporal API / واجهة برمجة Temporal

### Workflows

```typescript
// Task lifecycle
taskLifecycleWorkflow(input: TaskStateTransitionInput): Promise<{success: boolean, newState: string}>

// GitHub sync
githubSyncWorkflow(input: GitHubSyncInput): Promise<void>
githubSyncOnceWorkflow(workspacePath: string): Promise<any>

// Agent coordination
agentCoordinationWorkflow(input: AgentCoordinationInput): Promise<{success: boolean, sessionId: string | null}>

// Dependency resolution
dependencyResolutionWorkflow(input: DependencyResolutionInput): Promise<{resolved: boolean, unblocked: boolean}>
```

### Activities

```typescript
// GitHub activities
fetchProjectItems(projectId: string): Promise<GitHubProjectItem[]>
updateProjectItemField(projectId: string, itemId: string, fieldId: string, optionId: string): Promise<void>
syncFromGitHubActivity(workspacePath: string): Promise<any>

// Agent activities
spawnAgentActivity(prompt: string, workspacePath: string, options?: {...}): Promise<{sessionId: string | null}>
getAgentResponseActivity(prompt: string, workspacePath: string, options?: {...}): Promise<string>
matchAgentToTaskActivity(workspacePath: string, task: Task): Promise<{agentId: string | null, score: number}>

// Knowledge Base activities
addKnowledgeEntryActivity(workspacePath: string, input: CreateKnowledgeBaseInput): Promise<any>
getTaskContextActivity(workspacePath: string, taskId: string): Promise<any[]>

// Validation activities
validateTaskActivity(task: any): Promise<{valid: boolean, errors: string[]}>
validateCodeActivity(workspacePath: string, files: string[]): Promise<{valid: boolean, errors: string[]}>
validateStateTransitionActivity(currentState: string, newState: string): Promise<{valid: boolean}>

// File activities
createWorkspaceSnapshotActivity(sourcePath: string, destinationPath: string): Promise<string>
verifyWorkspaceActivity(workspacePath: string): Promise<{exists: boolean, accessible: boolean}>
```

---

## Data Models / نماذج البيانات

### Project

```typescript
interface Project {
  id: string
  name: string
  githubRepo: string
  githubProjectId: string | null
  workspacePath: string
  databasePath: string
  snapshotsDir: string
  sessionsFile: string
  analysis: string | null  // JSON
  config: string | null    // JSON
  createdAt: Date
  updatedAt: Date
  active: boolean
}
```

### Task

```typescript
interface Task {
  id: string
  projectId: string
  githubItemId: string | null
  githubIssueNumber: number | null
  title: string
  description: string | null
  state: 'backlog' | 'ready' | 'in_progress' | 'testing' | 'done' | 'blocked' | 'review'
  priority: 'high' | 'medium' | 'low' | null
  assignedAgent: string | null
  workspacePath: string | null
  sessionId: string | null
  filesToModify: string[]
  filesToRead: string[]
  filesToIgnore: string[]
  dependencies: string[]
  blockers: string[]
  createdAt: Date
  updatedAt: Date
}
```

### Agent

```typescript
interface Agent {
  id: string
  projectId: string
  type: string
  name: string
  description: string | null
  enabled: boolean
  capabilities: {
    canRead: boolean
    canWrite: boolean
    canTest: boolean
    canReview: boolean
    canDeploy: boolean
  }
  specializations: string[]
  filePatterns: string[]
  fileMappings: string[]
  labels: string[]
  promptConfig: Record<string, any>
  validationConfig: Record<string, any> | null
  limitsConfig: {
    maxConcurrentTasks: number
    timeout: number
  }
  createdAt: Date
  updatedAt: Date
}
```

---

*For detailed type definitions, see `src/types/index.ts`*
