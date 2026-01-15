-- Initial Database Schema
-- Projects table
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  github_repo TEXT NOT NULL,
  github_project_id TEXT,
  workspace_path TEXT NOT NULL,
  database_path TEXT NOT NULL,
  snapshots_dir TEXT NOT NULL,
  sessions_file TEXT NOT NULL,
  analysis TEXT, -- JSON: codebase analysis
  config TEXT, -- JSON: project config
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  active BOOLEAN DEFAULT 1
);

-- Agents table (stored in DB)
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  enabled BOOLEAN DEFAULT 1,
  capabilities TEXT NOT NULL, -- JSON
  specializations TEXT NOT NULL, -- JSON array
  file_patterns TEXT NOT NULL, -- JSON array
  file_mappings TEXT NOT NULL, -- JSON array: actual files
  labels TEXT NOT NULL, -- JSON array
  prompt_config TEXT NOT NULL, -- JSON: prompt configuration
  validation_config TEXT, -- JSON: validation rules
  limits_config TEXT, -- JSON: limits
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  UNIQUE(project_id, type)
);

-- Tasks table
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  github_item_id TEXT,
  github_issue_number INTEGER,
  title TEXT NOT NULL,
  description TEXT,
  state TEXT NOT NULL,
  priority TEXT,
  assigned_agent TEXT,
  workspace_path TEXT,
  session_id TEXT,
  files_to_modify TEXT, -- JSON array
  files_to_read TEXT, -- JSON array
  files_to_ignore TEXT, -- JSON array
  dependencies TEXT, -- JSON array: task IDs
  blockers TEXT, -- JSON array: task IDs
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (assigned_agent) REFERENCES agents(id)
);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
  session_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  task_id TEXT,
  agent_id TEXT NOT NULL,
  workspace_path TEXT NOT NULL,
  status TEXT NOT NULL, -- active, completed, paused
  context TEXT, -- JSON
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (task_id) REFERENCES tasks(id),
  FOREIGN KEY (agent_id) REFERENCES agents(id)
);

-- Knowledge Base table
CREATE TABLE IF NOT EXISTS knowledge_base (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  task_id TEXT,
  agent_id TEXT NOT NULL,
  content_type TEXT NOT NULL, -- api, component, test, decision
  content TEXT NOT NULL, -- JSON
  metadata TEXT, -- JSON
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (task_id) REFERENCES tasks(id),
  FOREIGN KEY (agent_id) REFERENCES agents(id)
);

-- Sync state table
CREATE TABLE IF NOT EXISTS sync_state (
  project_id TEXT PRIMARY KEY,
  last_sync_at DATETIME,
  sync_status TEXT, -- syncing, synced, error
  last_github_item_id TEXT,
  error_message TEXT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_state ON tasks(state);
CREATE INDEX IF NOT EXISTS idx_agents_project ON agents(project_id);
CREATE INDEX IF NOT EXISTS idx_sessions_project ON sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_kb_project ON knowledge_base(project_id);
CREATE INDEX IF NOT EXISTS idx_kb_type ON knowledge_base(content_type);
