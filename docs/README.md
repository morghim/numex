# Documentation Index / فهرس التوثيق
# OpenCode GitHub Bridge

## 📚 Documentation Files / ملفات التوثيق

### Getting Started / البدء

- **[README.md](../README.md)** - Main project README with quick start
- **[QUICK_REFERENCE.md](QUICK_REFERENCE.md)** - Quick command reference
- **[USER_GUIDE.md](USER_GUIDE.md)** - Comprehensive user guide

### User Guides / أدلة المستخدم

- **[WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md)** - Complete reference for all 18 GitHub webhook commands (`/fix`, `/review`, `/plan`, etc.)
- **[WEBHOOK_AUTOMATION.md](WEBHOOK_AUTOMATION.md)** - Event-driven automation: auto-plan on issue open/label, PR review/merge, CI failure auto-fix, discussion auto-discover, scheduled (stub); per-workspace config
- **[LEARNING_LOOP_GUIDE.md](LEARNING_LOOP_GUIDE.md)** - Auto-generated skills, rules, and pattern detection system
- **[PR_REVIEW_GUIDE.md](PR_REVIEW_GUIDE.md)** - AI-powered PR review workflow with inline comments
- **[BUILD_AND_FIX_GUIDE.md](BUILD_AND_FIX_GUIDE.md)** - Automated build → fail → fix → rebuild workflow
- **[AGENT_RUNTIME_ROUTING.md](AGENT_RUNTIME_ROUTING.md)** - Agent runtime routing: Cursor vs opencode, local Qwen3-Coder-Next, OpenRouter, Dockerfile.llm, Docker Compose, env vars, troubleshooting
- **[USER_GUIDE.md](USER_GUIDE.md#blueprint-v2-unified-learning-decision-loop)** - Blueprint v2: unified learning decision loop overview
- **[USER_GUIDE.md](USER_GUIDE.md#shared-memory--retrieval)** - Shared Memory v2 scopes and hybrid retrieval
- **[USER_GUIDE.md](USER_GUIDE.md#decision-policy--model-routing)** - Decision policy, confidence gates, and stage model routing
- **[USER_GUIDE.md](USER_GUIDE.md#metrics--monitoring)** - KPI dashboard commands and API endpoints
- **[DESIGNER.md](DESIGNER.md)** - Numex Designer: AI-powered logos, branding, UI, accessibility. Overview and index.
- **[DESIGNER_CLI.md](DESIGNER_CLI.md)** - Designer CLI reference: all `design` commands (create, list, export, audit, palette, etc.)
- **[DESIGNER_MCP_USAGE.md](DESIGNER_MCP_USAGE.md)** - Designer MCP tools for agents (design_create, design_refine, design_export, etc.)

### Implementation / التنفيذ

- **[IMPLEMENTATION_STATUS.md](archive/IMPLEMENTATION_STATUS.md)** - Detailed implementation status
- **[IMPLEMENTATION_COMPLETE.md](archive/IMPLEMENTATION_COMPLETE.md)** - Implementation completion guide
- **[CODEBASE_ANALYSIS.md](archive/CODEBASE_ANALYSIS.md)** - Original codebase analysis

### Technical Documentation / التوثيق التقني

- **[ARCHITECTURE.md](ARCHITECTURE.md)** - System architecture documentation
- **[DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md)** - Developer guide and best practices
- **[API_REFERENCE.md](API_REFERENCE.md)** - API reference for services and repositories
- **[PLAN_VALIDATION.md](PLAN_VALIDATION.md)** - Plan-validation activity (second model, env vars, `validationGaps` shape, non-blocking)
- **[DOCS_AUDIT.md](DOCS_AUDIT.md)** - Documentation audit: gaps found and fixes applied (webhook commands, CLI, links)

### Legacy Documentation / التوثيق القديم

The following files document the original webhook-based system:
- `WEBHOOK_ANALYSIS.md` - Webhook system analysis
- `SNAPSHOT_FLOW.md` - Workspace snapshot flow
- `WORKSPACE_PROTECTION.md` - Workspace protection mechanisms
- `DEPLOYMENT_GUIDE.md` - Deployment instructions
- `SERVICE_SETUP.md` - Service setup guide

---

## 📖 Documentation by Topic / التوثيق حسب الموضوع

### For Users / للمستخدمين

1. **Getting Started**
   - Start with [README.md](../README.md)
   - Then read [USER_GUIDE.md](USER_GUIDE.md)
   - Keep [QUICK_REFERENCE.md](QUICK_REFERENCE.md) handy

2. **Webhook Commands (GitHub)**
   - Full command list: [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md)
   - Event-driven automation (auto-plan, PR review/merge, CI auto-fix, discussion): [WEBHOOK_AUTOMATION.md](WEBHOOK_AUTOMATION.md)
   - PR reviews: [PR_REVIEW_GUIDE.md](PR_REVIEW_GUIDE.md)
   - Build-and-fix: [BUILD_AND_FIX_GUIDE.md](BUILD_AND_FIX_GUIDE.md)

3. **Learning & Decision Intelligence**
   - Blueprint v2 overview: [USER_GUIDE.md](USER_GUIDE.md#blueprint-v2-unified-learning-decision-loop)
   - Shared memory and retrieval: [USER_GUIDE.md](USER_GUIDE.md#shared-memory--retrieval)
   - Decision policy and model routing: [USER_GUIDE.md](USER_GUIDE.md#decision-policy--model-routing)
   - Learning loop deep dive: [LEARNING_LOOP_GUIDE.md](LEARNING_LOOP_GUIDE.md)

4. **Common Tasks**
   - Project setup: [USER_GUIDE.md](USER_GUIDE.md#project-management)
   - Task management: [USER_GUIDE.md](USER_GUIDE.md#task-management)
   - Agent management: [USER_GUIDE.md](USER_GUIDE.md#agent-management)
   - GitHub sync: [USER_GUIDE.md](USER_GUIDE.md#github-integration)
   - Knowledge base & semantic search: [USER_GUIDE.md](USER_GUIDE.md#knowledge-base)

5. **Cursur CLI – skills & rules**
   - [CURSUR_USAGE.md](CURSUR_USAGE.md) – Cursur CLI, `.cursur/` layout, **skill add** and **cursur rule add** (add from URL or GitHub with `--yes` / `--dry-run`), create skill/rule/subagent, migrate.

6. **Numex Designer**
   - [DESIGNER.md](DESIGNER.md) – Overview: logos, branding, UI, presets, versioning, accessibility, palette, export.
   - [DESIGNER_CLI.md](DESIGNER_CLI.md) – Full CLI: `design create`, `design list`, `design export`, `design audit`, `design palette`, etc.
   - [DESIGNER_MCP_USAGE.md](DESIGNER_MCP_USAGE.md) – MCP tools for agents.

### For Developers / للمطورين

1. **Architecture**
   - [ARCHITECTURE.md](ARCHITECTURE.md) - System architecture
   - [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md) - Development guide
   - [API_REFERENCE.md](API_REFERENCE.md) - API documentation

2. **Implementation Details**
   - [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md) - What's implemented
   - [CODEBASE_ANALYSIS.md](../CODEBASE_ANALYSIS.md) - Codebase structure

---

## 🎯 Quick Links / روابط سريعة

### Setup
- [Installation](../README.md#installation)
- [Quick Start](../README.md#quick-start)
- [Configuration](../README.md#configuration)

### Usage
- [CLI Commands](QUICK_REFERENCE.md)
- [Webhook Commands](WEBHOOK_COMMANDS.md)
- [User Guide](USER_GUIDE.md)

### Features
- [Agent Runtime Routing](AGENT_RUNTIME_ROUTING.md)
- [Learning Loop](LEARNING_LOOP_GUIDE.md)
- [Blueprint v2 (User Guide)](USER_GUIDE.md#blueprint-v2-unified-learning-decision-loop)
- [Shared Memory & Retrieval](USER_GUIDE.md#shared-memory--retrieval)
- [Decision Policy & Model Routing](USER_GUIDE.md#decision-policy--model-routing)
- [KPI Dashboard](USER_GUIDE.md#metrics--monitoring)
- [PR Review](PR_REVIEW_GUIDE.md)
- [Build-and-Fix](BUILD_AND_FIX_GUIDE.md)
- [Designer](DESIGNER.md) — [CLI](DESIGNER_CLI.md) · [MCP](DESIGNER_MCP_USAGE.md)

### Development
- [Architecture](ARCHITECTURE.md)
- [Developer Guide](DEVELOPER_GUIDE.md)
- [API Reference](API_REFERENCE.md)

---

## 📝 Documentation Standards / معايير التوثيق

All documentation follows these standards:
- ✅ Bilingual (English/Arabic)
- ✅ Clear structure with table of contents
- ✅ Code examples with expected output
- ✅ Troubleshooting sections
- ✅ Best practices

---

*For questions or improvements, please open an issue*
