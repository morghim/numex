# Discuss CLI Command / أمر المناقشة

The **discuss** command lets you ask an expert agent about your workspace (how to implement features, fix bugs, architecture) or run a **multi-model debate** where several AI models discuss a topic, reply to each other, and vote on the best answer. Results are posted as a **GitHub Discussion** for visibility and threading.

---

## Table of Contents

1. [Overview](#overview)
2. [Configuration](#configuration)
3. [Usage](#usage)
4. [Expert Mode (default)](#expert-mode-default)
5. [Agent Debate Mode (`--agent`)](#agent-debate-mode---agent)
6. [Feature Details](#feature-details)
7. [Examples](#examples)
8. [Troubleshooting](#troubleshooting)

---

## Overview

| Mode | Invocation | What it does |
|------|------------|--------------|
| **Expert** | `discuss "<topic>"` | Single agent answers using workspace context; can ask you follow-up questions; then creates a GitHub Discussion with the result. |
| **Agent Debate** | `discuss "<topic>" --agent` | N random models from a pool debate in rounds, post comments (and reply-to-reply) on a GitHub Discussion, then vote on the best approach; final vote tally is posted. |

Both modes use the same workspace context (codebase analysis + optional knowledge base) and require a **GitHub repo** (from `--repo` or the workspace’s project config). Use `--no-post` to skip creating/updating a GitHub Discussion and only print the result locally.

---

## Configuration

All discuss-related settings are driven by **environment variables** (and optional CLI overrides). There are no separate config files for discuss.

### Environment variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DISCUSS_MODEL_POOL` | Comma-separated list of model identifiers used in **agent debate** mode (e.g. `anthropic/claude-3-5-sonnet,openai/gpt-4o`). If empty, agent debate requires `--model-pool` on the CLI. | (empty — must set or use `--model-pool`) |
| `DISCUSS_MAX_MODELS` | Maximum number of models that participate in a single debate. | `3` |
| `DISCUSS_MAX_REPLIES` | Maximum number of debate rounds (each model can post once per round). | `5` |
| `DISCUSS_GITHUB_CATEGORY` | GitHub Discussions category name for new discussions (e.g. `General`, `Ideas`). Must exist in the repo. | `General` |

### Where to set them

- **User/machine:** In your shell profile or a `.env` file (e.g. project root or `~/.config/numex/` if you use one). Good for API-backed models and personal defaults.
- **CI / deployment:** In your pipeline or server environment.

### Example `.env` snippet

```bash
# Discuss: multi-model debate pool (comma-separated)
DISCUSS_MODEL_POOL=anthropic/claude-3-5-sonnet,openai/gpt-4o,google/gemini-pro

# Debate limits
DISCUSS_MAX_MODELS=4
DISCUSS_MAX_REPLIES=5

# GitHub Discussions category (must exist in the repo)
DISCUSS_GITHUB_CATEGORY=General
```

### Config source in code

These are read in `src/config/index.ts` under the `config.discuss` object. CLI options override these defaults for that run only.

---

## Usage

### Basic syntax

```bash
npm run cli discuss "<topic>" [options]
# or
opencode-bridge discuss "<topic>" [options]
```

### Options

| Option | Description |
|--------|-------------|
| `--workspace <path>` | Workspace (project) path. If omitted, the CLI may prompt to select a project. |
| `--repo <owner/repo>` | GitHub repo (e.g. `owner/repo`). If omitted, derived from the workspace’s project config when available. |
| `--agent` | Enable **agent debate** mode: multiple models discuss and vote. |
| `--models <n>` | Number of models in the debate (agent mode). Overrides `DISCUSS_MAX_MODELS`. |
| `--max-replies <n>` | Max debate rounds (agent mode). Overrides `DISCUSS_MAX_REPLIES`. |
| `--model-pool <list>` | Comma-separated model list for this run. Overrides `DISCUSS_MODEL_POOL`. |
| `--no-post` | Do not create or update a GitHub Discussion; print the result only. |

### Requirements

- **Workspace:** A valid project/workspace path (with codebase the agent can analyze).
- **Repo:** Either `--repo owner/repo` or a project linked to a GitHub repo so the CLI can create discussions.
- **GitHub CLI:** `gh` must be installed and authenticated (`gh auth login`). The discuss command uses `gh api graphql` for Discussions.
- **Agent debate:** When using `--agent`, at least one model must be available (via `DISCUSS_MODEL_POOL` or `--model-pool`).

---

## Expert Mode (default)

When you run `discuss "<topic>"` **without** `--agent`, a single expert agent:

1. **Analyzes the workspace** (framework, language, structure, key dependencies).
2. **Optionally injects knowledge-base context** (if the workspace has a project and KB entries).
3. **Answers your question** in one shot, or **asks follow-up questions** if it needs more detail.
4. **After you answer (or skip),** the final answer is printed and, unless you used `--no-post`, a **GitHub Discussion** is created with the topic and the agent’s summary.

### Follow-up flow

- If the agent’s response is detected as “needs more information” (e.g. explicit questions or markers), the CLI prints the response and prompts you for an answer.
- You can type your answer and press Enter; the agent is then called again with the topic plus your answer as additional context.
- To stop follow-ups and post as-is, answer `skip` (or leave empty and continue); the discussion will be created with the current summary.

### When to use

- “How should we implement feature X in this codebase?”
- “What’s the best way to fix this bug given our stack?”
- “Recommend an architecture for Y given our current structure.”

---

## Agent Debate Mode (`--agent`)

When you run `discuss "<topic>" --agent`:

1. **Model selection:** Up to `--models` (or `DISCUSS_MAX_MODELS`) models are chosen **at random** from the pool (`DISCUSS_MODEL_POOL` or `--model-pool`).
2. **Discussion creation:** A new GitHub Discussion is created with the topic and workspace context (unless `--no-post`).
3. **Debate rounds:** For each round (up to `--max-replies` / `DISCUSS_MAX_REPLIES`):
   - Each model sees the full thread.
   - Each model can post a **top-level comment** or a **reply to another model’s comment** (reply-to-reply).
   - Replies are posted on GitHub so the thread is a real discussion.
4. **Voting:** After the last round, each model is asked to vote on the best approach/answer (choice + reason).
5. **Summary:** Vote results are tallied, a winner is chosen, and a final comment is posted with the vote summary and individual votes.

### Reply-to-reply

- Models are instructed to optionally start a reply with `REPLY_TO: <author>` so the system can post their message as a **threaded reply** under that comment.
- This keeps the discussion readable and allows real back-and-forth between models.

### When to use

- “What’s the best approach to implement X?” with multiple perspectives.
- “How should we fix bug Y?” with debate and a voted recommendation.
- Design or architecture decisions where you want several model “opinions” and a clear winner.

---

## Feature Details

### Workspace context (both modes)

- **Codebase analysis:** Framework, primary language, package manager, key dependencies, high-level structure, file patterns. Same pipeline as `agent ask`.
- **Knowledge base:** If the workspace has a linked project, learned rules/skills/KB entries can be injected (with token limits) to inform the answer.

### GitHub Discussion lifecycle

- **Create:** Title is derived from the topic (truncated); body includes the topic and, in expert mode, the agent’s summary, or in agent mode, the initial context and a short note that it’s an automated debate.
- **Category:** Uses `DISCUSS_GITHUB_CATEGORY` (or default `General`). The category must exist in the repo.
- **Comments:** All agent/model posts and the final vote summary are posted via the GitHub GraphQL API (`gh api graphql`), so you get real top-level and threaded comments.

### Limits and overrides

- **Expert mode:** Single agent, no round limit; only follow-up Q&A and then one summary.
- **Agent mode:**
  - **Models:** Capped by `--models` / `DISCUSS_MAX_MODELS`.
  - **Rounds:** Capped by `--max-replies` / `DISCUSS_MAX_REPLIES`.
  - **Pool:** Must have at least one model (env or `--model-pool`).

### Security and tokens

- **GitHub:** Uses the existing `gh` CLI auth; no separate token is required for discuss. Ensure `gh auth login` has been run and has scope for the repo.
- **Models:** Each model identifier (e.g. `anthropic/claude-3-5-sonnet`) uses whatever API keys and config the rest of the platform uses for that provider; discuss does not add new credential handling.

---

## Examples

### Expert: “How should we add caching?”

```bash
npm run cli discuss "How should we add caching to the API?" --workspace ./workspaces/my-app --repo myorg/my-app
```

With follow-up, you’ll see the agent’s reply and a prompt; type your answer or `skip`, then the discussion is created.

### Expert: print only (no GitHub post)

```bash
npm run cli discuss "Best way to fix the login timeout bug?" --no-post
```

### Agent debate: 3 models, 3 rounds

```bash
export DISCUSS_MODEL_POOL=anthropic/claude-3-5-sonnet,openai/gpt-4o,google/gemini-pro
npm run cli discuss "What's the best architecture for real-time notifications?" --agent --models 3 --max-replies 3
```

### Agent debate: override pool for one run

```bash
npm run cli discuss "How to implement feature flags?" --agent --model-pool "openai/gpt-4o,anthropic/claude-3-5-sonnet" --repo myorg/repo
```

### Using project-linked repo (no `--repo`)

If your workspace is already linked to a project with `githubRepo` set, you can omit `--repo`:

```bash
cd /path/to/workspace
npm run cli discuss "Refactor strategy for the auth module?" --agent
```

---

## Troubleshooting

| Issue | What to check |
|-------|----------------|
| “Repo unknown” | Pass `--repo owner/repo` or ensure the workspace’s project has `githubRepo` configured. |
| “No models configured” (agent mode) | Set `DISCUSS_MODEL_POOL` or use `--model-pool "model1,model2"`. |
| “Discussion category not found” | Ensure the repo has a category with the name in `DISCUSS_GITHUB_CATEGORY` (e.g. `General`). Create it in the repo’s Discussion settings if needed. |
| `gh` errors | Run `gh auth login` and ensure you have access to the repo. The discuss command uses `gh api graphql`. |
| Empty or failed agent response | Check model/API configuration and logs; expert mode will throw on empty response. |
| Vote parse errors in agent mode | Models sometimes don’t return valid JSON; the service records a fallback “Could not parse structured vote” and still includes that model in the tally. |

For more on the platform’s agent and project setup, see [USER_GUIDE.md](USER_GUIDE.md) and [AGENT_RUNTIME_ROUTING.md](AGENT_RUNTIME_ROUTING.md).
