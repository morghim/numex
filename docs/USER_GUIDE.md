# User Guide / دليل المستخدم
# OpenCode GitHub Bridge

## Table of Contents / المحتويات

1. [Getting Started](#getting-started)
2. [Project Management](#project-management)
3. [Task Management](#task-management)
4. [Agent Management](#agent-management)
5. [GitHub Integration](#github-integration)
6. [Temporal Workflows](#temporal-workflows)
7. [Knowledge Base](#knowledge-base)
8. [Troubleshooting](#troubleshooting)

---

## Getting Started / البدء

### Initial Setup

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Setup Temporal**
   ```bash
   npm run temporal:setup
   ```

3. **Verify Setup**
   ```bash
   npm run cli system status
   ```

### Your First Project

1. **Initialize Project**
   ```bash
   npm run init
   ```

2. **Follow the prompts:**
   - Project name
   - GitHub repository
   - Workspace path
   - GitHub Project (optional)

3. **Start Worker**
   ```bash
   npm run worker
   ```

---

## Project Management / إدارة المشاريع

### Creating a Project

Use the init script:
```bash
npm run init
```

Or manually:
```bash
npm run cli project add my-project owner/repo ./workspaces/my-project
```

### Viewing Projects

```bash
# List all projects
npm run cli project list

# Show project details
npm run cli project show my-project --workspace ./workspaces/my-project

# Check project status
npm run cli project status my-project --workspace ./workspaces/my-project
```

### Project Structure

Each project has:
- `.opencode/database.db` - SQLite database
- `.opencode/snapshots/` - Workspace snapshots
- `.opencode/config.json` - Project configuration
- Agent configurations in database

---

## Task Management / إدارة المهام

### Viewing Tasks

```bash
# List all tasks
npm run cli task list --workspace ./workspaces/my-project

# List tasks by state
npm run cli task list --workspace ./workspaces/my-project --state in_progress

# Show task details
npm run cli task show <task-id> --workspace ./workspaces/my-project
```

### Task States

- **backlog** - New tasks, not yet analyzed
- **ready** - Ready for assignment
- **in_progress** - Assigned to agent, being worked on
- **testing** - Code complete, awaiting QA
- **done** - Completed and tested
- **blocked** - Waiting on dependencies
- **review** - Ready for human review

### Moving Tasks

```bash
# Move task to new state
npm run cli task move <task-id> ready --workspace ./workspaces/my-project
```

### Assigning Tasks

```bash
# Assign task to agent
npm run cli task assign <task-id> <agent-id> --workspace ./workspaces/my-project
```

---

## Agent Management / إدارة الوكلاء

### Viewing Agents

```bash
# List enabled agents
npm run cli agent list --workspace ./workspaces/my-project

# List all agents (including disabled)
npm run cli agent list --workspace ./workspaces/my-project --all

# Show agent details
npm run cli agent show backend --workspace ./workspaces/my-project
```

### Agent Types

- **orchestrator** - Coordinates tasks and workflows
- **backend** - Backend/API development
- **frontend** - Frontend/UI development
- **qa** - Testing and quality assurance
- **devops** - CI/CD and infrastructure
- **generic** - General development tasks

### Enabling/Disabling Agents

```bash
# Enable agent
npm run cli agent enable <agent-id> --workspace ./workspaces/my-project

# Disable agent
npm run cli agent disable <agent-id> --workspace ./workspaces/my-project
```

---

## GitHub Integration / تكامل GitHub

### Syncing from GitHub

```bash
# Sync now (direct)
npm run cli sync now --workspace ./workspaces/my-project

# Sync via Temporal workflow
npm run cli sync now --workspace ./workspaces/my-project --temporal
```

### Sync Status

```bash
# Check sync status
npm run cli sync status --workspace ./workspaces/my-project
```

### GitHub Projects Setup

1. Create a GitHub Project in your repository
2. Note the Project ID
3. During init, provide the Project ID
4. Or update it later in the database

---

## Temporal Workflows / سير عمل Temporal

### Viewing Workflows

Access Temporal UI:
```
http://localhost:8080
```

Or use CLI:
```bash
npm run cli workflow list
npm run cli workflow status <workflow-id>
```

### Workflow Types

1. **Task Lifecycle** - Manages task state transitions
2. **GitHub Sync** - Synchronizes with GitHub Projects
3. **Agent Coordination** - Coordinates multi-agent work
4. **Dependency Resolution** - Resolves task dependencies

### Monitoring

- Temporal UI: http://localhost:8080
- Workflow history and status
- Activity execution logs
- Error tracking

---

## Knowledge Base / قاعدة المعرفة

### Viewing Knowledge

```bash
# List all entries
npm run cli kb list --workspace ./workspaces/my-project

# List by type
npm run cli kb list --workspace ./workspaces/my-project --type api

# Search
npm run cli kb search "user API" --workspace ./workspaces/my-project
```

### Knowledge Types

- **api** - API contracts and endpoints
- **component** - UI component specifications
- **test** - Test cases and results
- **decision** - Design decisions
- **documentation** - Documentation entries

---

## Troubleshooting / حل المشاكل

### Common Issues

**1. Temporal Not Running**
```bash
# Check status
docker ps

# Restart
docker-compose restart

# Check logs
docker-compose logs temporal
```

**2. GitHub CLI Not Authenticated**
```bash
gh auth login
gh auth status
```

**3. Agent Command Not Found**
```bash
# Check if agent exists
which agent

# Set environment variable
export AGENT_CMD=/path/to/agent
```

**4. Project Not Found**
```bash
# Verify workspace path
ls -la ./workspaces/my-project/.opencode/

# Check database exists
ls -la ./workspaces/my-project/.opencode/database.db
```

**5. Sync Errors**
```bash
# Check sync status
npm run cli sync status --workspace ./workspaces/my-project

# Check GitHub Project ID
npm run cli project show --workspace ./workspaces/my-project
```

---

## Best Practices / أفضل الممارسات

1. **Always use workspace paths** - Don't modify original repositories
2. **Monitor Temporal UI** - Check workflow status regularly
3. **Review agent configurations** - Ensure agents match your project
4. **Regular syncs** - Sync from GitHub regularly
5. **Backup databases** - Backup `.opencode/database.db` periodically

---

## Examples / أمثلة

### Complete Workflow Example

```bash
# 1. Initialize project
npm run init

# 2. Start worker
npm run worker

# 3. Sync from GitHub
npm run cli sync now --workspace ./workspaces/my-project

# 4. View tasks
npm run cli task list --workspace ./workspaces/my-project

# 5. Assign task to agent
npm run cli task assign <task-id> <agent-id> --workspace ./workspaces/my-project

# 6. Monitor in Temporal UI
# Open http://localhost:8080
```

---

*For more details, see [IMPLEMENTATION_COMPLETE.md](../IMPLEMENTATION_COMPLETE.md)*
