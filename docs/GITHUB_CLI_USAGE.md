# Using GitHub with Cursor CLI / استخدام GitHub مع Cursor CLI

## Overview / نظرة عامة

The OpenCode GitHub Bridge CLI provides comprehensive GitHub integration through the `gh` CLI tool. This guide covers all GitHub-related commands and features.

يوفر OpenCode GitHub Bridge CLI تكاملاً شاملاً مع GitHub من خلال أداة `gh` CLI. يغطي هذا الدليل جميع الأوامر والميزات المتعلقة بـ GitHub.

---

## Prerequisites / المتطلبات

### 1. Install GitHub CLI

```bash
# Check if GitHub CLI is installed
gh --version

# If not installed, install it:
# Ubuntu/Debian
sudo apt install gh

# macOS
brew install gh

# Or download from: https://cli.github.com/
```

### 2. Authenticate GitHub CLI

```bash
# Login to GitHub
gh auth login

# Check authentication status
gh auth status

# Verify you can access GitHub Projects
gh project list --owner <your-org>
```

### 3. Verify System Status

```bash
# Check if GitHub CLI is detected
npm run cli system status
```

---

## GitHub Configuration Commands / أوامر إعداد GitHub

### Configure GitHub Project

Link your workspace to a GitHub Project:

```bash
# Interactive configuration (lists available projects)
npm run cli project configure-github --workspace /path/to/workspace

# With specific project ID
npm run cli project configure-github \
  --workspace /path/to/workspace \
  --project-id PVT_kwHOBGK2Jc4BMoCp \
  --repo owner/repo-name
```

**What it does:**
- Lists available GitHub Projects for your organization
- Lets you select a project interactively
- Configures the workspace to sync with that project
- Sets up the GitHub repository connection

**Example:**
```bash
npm run cli project configure-github \
  --workspace /home/github/numrh-platform \
  --repo morghim/numrh-platform
```

---

## GitHub Sync Commands / أوامر مزامنة GitHub

### Sync from GitHub

Pull tasks from GitHub Projects into your local database:

```bash
# Sync now (direct)
npm run cli sync now --workspace /path/to/workspace

# Sync via Temporal workflow (recommended for production)
npm run cli sync now --temporal --workspace /path/to/workspace
```

**What it does:**
- Fetches all items from the configured GitHub Project
- Creates or updates local tasks in the database
- Maps GitHub Project fields to task states
- Updates task statuses based on GitHub Project status

**Example:**
```bash
npm run cli sync now --workspace /home/github/numrh-platform
```

**Output:**
```
Syncing from GitHub...
Sync Results
Items Processed: 15
Items Created: 3
Items Updated: 12
✅ Sync completed successfully
```

### Check Sync Status

```bash
npm run cli sync status --workspace /path/to/workspace
```

**Shows:**
- Last sync timestamp
- Sync status (idle, syncing, error)
- Last processed GitHub item ID
- Any error messages

---

## GitHub Status Commands / أوامر حالة GitHub

### List Pull Requests

View pull requests for your repository:

```bash
# List open PRs (default)
npm run cli status pr --workspace /path/to/workspace

# List closed PRs
npm run cli status pr --state closed --workspace /path/to/workspace

# List all PRs
npm run cli status pr --state all --workspace /path/to/workspace

# Limit results
npm run cli status pr --limit 50 --workspace /path/to/workspace
```

**Example Output:**
```
number  title                    draft  state  url
123     Add new feature          false  open   https://github.com/...
124     Fix bug                  false  open   https://github.com/...
```

### Combined Status

Get a summary of all GitHub-related information:

```bash
npm run cli status all --workspace /path/to/workspace
```

**Shows:**
- Number of agents
- Number of tasks (with in-progress count)
- Number of active sessions
- Number of open PRs

---

## GitHub Project Backlog Commands / أوامر قائمة المهام في GitHub

### Add Item to Backlog

Create a new issue and add it to the GitHub Project backlog:

```bash
npm run cli backlog add \
  --workspace /path/to/workspace \
  --title "Task title" \
  --body "Task description" \
  --repo owner/repo-name
```

**Options:**
- `--title`: Task title (required)
- `--body`: Task description
- `--repo`: GitHub repository (owner/repo format)
- `--labels`: Comma-separated labels (optional)

**Example:**
```bash
npm run cli backlog add \
  --workspace /home/github/numrh-platform \
  --title "Implement user authentication" \
  --body "Add JWT-based authentication system" \
  --repo morghim/numrh-platform \
  --labels "backend,security"
```

### List Backlog Items

View items in the GitHub Project backlog:

```bash
npm run cli backlog list --workspace /path/to/workspace
```

### Move Item in Backlog

Move an item to a different status in the GitHub Project:

```bash
npm run cli backlog move <item-id> \
  --workspace /path/to/workspace \
  --state READY
```

---

## Complete Workflow Example / مثال سير عمل كامل

### Step 1: Configure GitHub Project

```bash
# Initialize project (if not done)
npm run init

# Configure GitHub Project
npm run cli project configure-github \
  --workspace /home/github/numrh-platform \
  --repo morghim/numrh-platform
```

### Step 2: Sync Tasks from GitHub

```bash
# Sync tasks from GitHub Project
npm run cli sync now --workspace /home/github/numrh-platform
```

### Step 3: View Synced Tasks

```bash
# List all tasks
npm run cli task list --workspace /home/github/numrh-platform

# List backlog tasks
npm run cli task list --workspace /home/github/numrh-platform --state BACKLOG
```

### Step 4: Start Working on Tasks

```bash
# Start a specific task
npm run cli task start <task-id> --workspace /home/github/numrh-platform

# Or start multiple backlog tasks
npm run cli task start-backlog --workspace /home/github/numrh-platform --limit 5
```

### Step 5: Monitor Status

```bash
# Check overall status
npm run cli status all --workspace /home/github/numrh-platform

# Check PRs
npm run cli status pr --workspace /home/github/numrh-platform

# Check sync status
npm run cli sync status --workspace /home/github/numrh-platform
```

---

## GitHub CLI Service Features / ميزات خدمة GitHub CLI

The system uses `GitHubCLIService` which wraps the `gh` CLI. Available operations:

### Projects

```typescript
// List projects for an owner
await githubCLI.listProjects('owner-name');

// Get project details
await githubCLI.getProject('project-id');

// List project items
await githubCLI.listProjectItems('project-id');
```

### Issues

```typescript
// Get issue
await githubCLI.getIssue('owner/repo', issueNumber);

// Create comment
await githubCLI.createComment('owner/repo', issueNumber, 'Comment text');

// Add issue to project
await githubCLI.addIssueToProject('project-id', issueId);
```

### Pull Requests

```typescript
// List pull requests
await githubCLI.listPullRequests('owner/repo', 'open', 20);

// Get pull request
await githubCLI.getPullRequest('owner/repo', prNumber);
```

### Project Fields

```typescript
// Get project fields
await githubCLI.getProjectFields('project-id');

// Update item field
await githubCLI.updateItemField('project-id', 'item-id', 'field-id', 'option-id');
```

---

## Troubleshooting / استكشاف الأخطاء

### GitHub CLI Not Authenticated

**Error:** `GitHub CLI error: authentication required`

**Solution:**
```bash
gh auth login
gh auth status
```

### Project Not Found

**Error:** `No GitHub projects found`

**Solution:**
1. Verify you have access to the organization:
   ```bash
   gh project list --owner <org-name>
   ```

2. Check repository access:
   ```bash
   gh repo view owner/repo-name
   ```

3. Use project ID directly:
   ```bash
   npm run cli project configure-github \
     --workspace /path/to/workspace \
     --project-id PVT_kwHOBGK2Jc4BMoCp
   ```

### Sync Errors

**Error:** `Failed to sync from GitHub`

**Solution:**
1. Check GitHub CLI authentication:
   ```bash
   gh auth status
   ```

2. Verify project ID is configured:
   ```bash
   npm run cli project status --workspace /path/to/workspace
   ```

3. Check sync status:
   ```bash
   npm run cli sync status --workspace /path/to/workspace
   ```

### No PRs Listed

**Error:** `No PRs found` or `No GitHub repo configured`

**Solution:**
1. Configure GitHub repository:
   ```bash
   npm run cli project configure-github \
     --workspace /path/to/workspace \
     --repo owner/repo-name
   ```

2. Verify repository access:
   ```bash
   gh repo view owner/repo-name
   ```

---

## Environment Variables / متغيرات البيئة

No special environment variables are required for GitHub CLI integration. The system uses:
- `gh` CLI authentication (via `gh auth login`)
- Project configuration stored in database
- Repository information from project settings

---

## Related Documentation / وثائق ذات صلة

- [Quick Reference](./QUICK_REFERENCE.md) - Common commands
- [CLI Task Start Guide](./CLI_START_TASKS_GUIDE.md) - Starting tasks
- [Sync Service](./GITHUB_SYNC_ANSWER.md) - Sync functionality details
- [Project Configuration](./DEVELOPER_GUIDE.md) - Project setup

---

## Summary / الملخص

**Key GitHub CLI Commands:**

1. **Configure:** `npm run cli project configure-github`
2. **Sync:** `npm run cli sync now`
3. **Status:** `npm run cli status pr`
4. **Backlog:** `npm run cli backlog add/list/move`

**Requirements:**
- ✅ GitHub CLI (`gh`) installed and authenticated
- ✅ GitHub Project ID configured
- ✅ Repository access permissions

**Workflow:**
1. Configure GitHub Project → 2. Sync tasks → 3. Work on tasks → 4. Monitor status

---

*Last updated: Based on current codebase analysis*
