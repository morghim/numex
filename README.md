# OpenCode GitHub Bridge
# جسر OpenCode GitHub

A comprehensive AI development platform that bridges GitHub Projects with specialized AI agents, enabling automated task management, code generation, and intelligent project coordination.

منصة تطوير بالذكاء الاصطناعي تربط GitHub Projects بوكلاء AI متخصصين، مما يتيح إدارة المهام تلقائياً وإنشاء الكود وتنسيق المشاريع الذكية.

---

## 🚀 Features / الميزات

- ✅ **Multi-Project Support** - Manage multiple projects independently
- ✅ **Specialized AI Agents** - Backend, Frontend, QA, DevOps agents
- ✅ **Automatic Codebase Analysis** - Detects project structure and sets up agents
- ✅ **GitHub Projects Integration** - Bidirectional sync with GitHub Projects
- ✅ **Temporal Workflows** - Robust workflow orchestration
- ✅ **Knowledge Sharing** - Agents share context and knowledge
- ✅ **CLI Management** - Full command-line interface
- ✅ **Task Lifecycle** - Backlog → Ready → In Progress → Testing → Done

---

## 📋 Prerequisites / المتطلبات

- Node.js 18+ and npm
- Docker and Docker Compose (for Temporal)
- GitHub CLI (`gh`) - [Install](https://cli.github.com/)
- Cursor CLI (`agent`) - Should be installed at `/home/github/.local/bin/agent`

---

## 🛠️ Installation / التثبيت

### 1. Clone and Install

```bash
git clone <repository-url>
cd opencode-github-bridge
npm install
```

### 2. Setup Temporal

```bash
npm run temporal:setup
# Or manually:
docker-compose up -d
```

This starts:
- Temporal server (localhost:7233)
- Temporal UI (http://localhost:8080)
- PostgreSQL database

### 3. Configure Environment

Copy `.env.temporal` and configure if needed:
```bash
cp .env.temporal .env
# Edit .env with your settings
```

---

## 🎯 Quick Start / البدء السريع

### Initialize Your First Project

```bash
npm run init
```

The init script will:
1. Ask for project details (name, GitHub repo, workspace path)
2. Clone the repository (optional)
3. Analyze the codebase automatically
4. Setup agents based on detected patterns
5. Create database and configuration
6. Link to GitHub Project (optional)

### Start Temporal Worker

```bash
npm run worker
```

This runs the Temporal worker to process workflows.

### Use CLI Commands

```bash
# List projects
npm run cli project list

# List tasks
npm run cli task list --workspace ./workspaces/my-project

# List agents
npm run cli agent list --workspace ./workspaces/my-project

# Sync from GitHub
npm run cli sync now --workspace ./workspaces/my-project

# System status
npm run cli system status
```

---

## 📖 CLI Commands / أوامر CLI

### Project Commands

```bash
opencode-bridge project list                    # List all projects
opencode-bridge project show [name]             # Show project details
opencode-bridge project add <name> <repo> <path> # Add new project
opencode-bridge project status [name]           # Show project status
```

### Task Commands

```bash
opencode-bridge task list [--workspace <path>] [--state <state>]
opencode-bridge task show <task-id> [--workspace <path>]
opencode-bridge task move <task-id> <state> [--workspace <path>]
opencode-bridge task assign <task-id> <agent-id> [--workspace <path>]
```

### Agent Commands

```bash
opencode-bridge agent list [--workspace <path>] [--all]
opencode-bridge agent show [agent-id] [--workspace <path>]
opencode-bridge agent enable [agent-id] [--workspace <path>]
opencode-bridge agent disable [agent-id] [--workspace <path>]
```

### Sync Commands

```bash
opencode-bridge sync status [--workspace <path>]
opencode-bridge sync now [--workspace <path>] [--temporal]
opencode-bridge sync setup [project-name]
```

### Workflow Commands

```bash
opencode-bridge workflow list
opencode-bridge workflow status <workflow-id>
opencode-bridge workflow cancel <workflow-id>
```

### Knowledge Base Commands

```bash
opencode-bridge kb list [--workspace <path>] [--type <type>]
opencode-bridge kb show <entry-id> [--workspace <path>]
opencode-bridge kb search <query> [--workspace <path>]
```

### System Commands

```bash
opencode-bridge system status
opencode-bridge system logs [--tail <n>] [--follow]
opencode-bridge system config
```

---

## 🏗️ Architecture / البنية المعمارية

### Project Structure

```
opencode-github-bridge/
├── src/
│   ├── cli/                    # CLI commands
│   ├── config/                 # Configuration
│   ├── database/               # Database layer
│   │   ├── migrations/         # Database migrations
│   │   └── repositories/       # Repository pattern
│   ├── services/               # Business logic
│   ├── temporal/               # Temporal integration
│   │   ├── activities/         # Temporal activities
│   │   ├── workflows/          # Temporal workflows
│   │   └── workers/            # Temporal workers
│   └── utils/                  # Utilities
├── scripts/
│   ├── init.ts                 # Project initialization
│   └── temporal-setup.sh       # Temporal setup
├── docker-compose.yml           # Temporal Docker setup
└── .env.temporal               # Temporal configuration
```

### Components

1. **CLI Layer** - Command-line interface for management
2. **Services Layer** - Business logic (projects, tasks, agents, sync)
3. **Repository Layer** - Data access abstraction
4. **Database Layer** - SQLite storage (per project)
5. **Temporal Layer** - Workflow orchestration
6. **Agent Layer** - AI agent management (Cursor CLI)
7. **GitHub Layer** - GitHub integration (gh CLI)

---

## 🔧 Configuration / التكوين

### Environment Variables

**Temporal (.env.temporal):**
```bash
TEMPORAL_ADDRESS=localhost:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=opencode-tasks
```

**Agent:**
```bash
AGENT_CMD=/home/github/.local/bin/agent
```

### Project Configuration

Each project stores configuration in `.opencode/config.json`:
- Project metadata
- GitHub Project ID
- Agent configurations
- Codebase analysis results

---

## 📚 Documentation / التوثيق

- **[Implementation Status](IMPLEMENTATION_STATUS.md)** - Detailed implementation status
- **[Implementation Complete](IMPLEMENTATION_COMPLETE.md)** - Completion guide
- **[Codebase Analysis](CODEBASE_ANALYSIS.md)** - Original codebase analysis
- **[docs/](docs/)** - Additional documentation

---

## 🎯 Key Concepts / المفاهيم الرئيسية

### Projects

Each project is isolated with its own:
- Database (`.opencode/database.db`)
- Workspace snapshots (`.opencode/snapshots/`)
- Agent configurations
- Knowledge base

### Agents

Agents are automatically configured based on codebase analysis:
- **Orchestrator** - Coordinates tasks and workflows
- **Backend** - API and server-side development
- **Frontend** - UI and client-side development
- **QA** - Testing and quality assurance
- **DevOps** - CI/CD and infrastructure

### Tasks

Tasks follow a lifecycle:
```
BACKLOG → READY → IN_PROGRESS → TESTING → DONE
```

Tasks can be:
- Blocked by dependencies
- Assigned to agents
- Synced with GitHub Projects

### Knowledge Base

Agents share knowledge through the Knowledge Base:
- API contracts
- Component specifications
- Test results
- Design decisions

---

## 🔄 Workflow / سير العمل

### Typical Workflow

1. **Project Initialization**
   ```bash
   npm run init
   ```

2. **GitHub Sync**
   ```bash
   npm run cli sync now --workspace ./workspaces/my-project
   ```

3. **Task Processing**
   - Tasks sync from GitHub Projects
   - Orchestrator assigns to agents
   - Agents work in isolated snapshots
   - Results sync back to GitHub

4. **Monitoring**
   - Temporal UI: http://localhost:8080
   - CLI commands for status
   - System logs

---

## 🧪 Development / التطوير

### Run in Development Mode

```bash
# Start Temporal
npm run temporal:setup

# Start worker (in separate terminal)
npm run worker

# Use CLI
npm run cli <command>
```

### Build

```bash
npm run build
```

### Testing

```bash
npm test
```

---

## 📝 Scripts / السكريبتات

- `npm run init` - Initialize new project
- `npm run cli` - Run CLI commands
- `npm run worker` - Start Temporal worker
- `npm run temporal:setup` - Setup Temporal with Docker
- `npm run build` - Build TypeScript
- `npm test` - Run tests

---

## 🔐 Security / الأمان

- Workspace snapshots protect original repositories
- Agents work in isolated environments
- Database per project (isolation)
- GitHub authentication via `gh` CLI

---

## 🐛 Troubleshooting / حل المشاكل

### Temporal Not Running

```bash
# Check Docker
docker ps

# Check logs
docker-compose logs temporal

# Restart
docker-compose restart
```

### GitHub CLI Not Authenticated

```bash
gh auth login
```

### Agent Command Not Found

Set `AGENT_CMD` environment variable:
```bash
export AGENT_CMD=/path/to/agent
```

---

## 📄 License

MIT

---

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

---

## 📞 Support

For issues and questions, please open an issue on GitHub.

---

*Last Updated: Implementation Complete - Ready for Use*
